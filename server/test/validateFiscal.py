"""Offline XSD and XMLDSig validation with pinned official ZIPs. See docs/fiscal.md."""
import base64
import datetime as dt
import hashlib
import json
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile
import zipfile

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from cryptography.hazmat.primitives.serialization import pkcs12
from lxml import etree

PACKAGES = {
    'nfe': 'bcbf6b277f79a6983d69016dfe0430f09b8a191997a4706a24938acddc18dc81',
    'nfse': '1674752917cda3f7d7ba318c4550e2dd9a1c5af93009680f24f42616db4529e3',
}
DS = '{http://www.w3.org/2000/09/xmldsig#}'


def schemas(directory, packages):
    result = {}
    for (kind, digest), path in zip(PACKAGES.items(), packages):
        if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
            raise ValueError(f'Pacote diferente da referência oficial fixada para {kind}')
        target = directory / kind
        with zipfile.ZipFile(path) as archive:
            for name in archive.namelist():
                if name.endswith('.xsd'):
                    archive.extract(name, target)
        version = {'nfe': '4.00', 'nfse': '1.02'}[kind]
        for doc in (['nfe'] if kind == 'nfe' else ['DPS', 'pedRegEvento']):
            schema = next(target.rglob(f'{doc}_v{version}.xsd'))
            result[kind, doc] = etree.XMLSchema(etree.parse(str(schema)))
    return result


def generate():
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    password = secrets.token_hex(20)
    now = dt.datetime.now(dt.timezone.utc)
    name = x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, 'Teste:11222333000181')])

    def pfx(days):
        cert = (x509.CertificateBuilder().issuer_name(name).subject_name(name).public_key(key.public_key())
                .serial_number(x509.random_serial_number()).not_valid_before(now - dt.timedelta(days=2))
                .not_valid_after(now + dt.timedelta(days=days)).sign(key, hashes.SHA256()))
        data = pkcs12.serialize_key_and_certificates(None, key, cert, None,
            serialization.BestAvailableEncryption(password.encode()))
        return base64.b64encode(data).decode()

    payload = json.dumps(dict(valid=pfx(1), expired=pfx(-1), password=password))
    samples = subprocess.run(['node', str(Path(__file__).with_name('fiscalXmlSamples.cjs'))],
                             input=payload.encode(), stdout=subprocess.PIPE, check=True, timeout=100)
    return key.public_key(), json.loads(samples.stdout)


def canonical(node):
    # Materialize the inherited default namespace on the subtree root before C14N.
    return etree.tostring(etree.fromstring(etree.tostring(node, with_tail=False)), method='c14n')


def verify(root, key):
    info = root.find(f'{DS}Signature/{DS}SignedInfo')
    ref = info.find(f'{DS}Reference')
    if ref.get('URI') != '#' + root[0].get('Id'):
        raise ValueError('Referência da assinatura divergente')
    algorithm = hashes.SHA1() if etree.QName(root).localname == 'NFe' else hashes.SHA256()
    digest = hashes.Hash(algorithm)
    digest.update(canonical(root[0]))
    if digest.finalize() != base64.b64decode(ref.findtext(f'{DS}DigestValue')):
        raise ValueError('Digest do conteúdo divergente')
    signature = base64.b64decode(root.findtext(f'{DS}Signature/{DS}SignatureValue'))
    key.verify(signature, canonical(info), padding.PKCS1v15(), algorithm)


def main():
    if len(sys.argv) != 3:
        sys.exit('validateFiscal.py NFE_010h.zip NFSE_102.zip')
    with tempfile.TemporaryDirectory() as tmp:
        validators = schemas(Path(tmp), map(Path, sys.argv[1:]))
        key, samples = generate()
        failures = 0
        for label, env, xml in samples:
            root = etree.fromstring(xml.encode())
            doc = etree.QName(root).localname
            schema = validators['nfe', 'nfe'] if doc == 'NFe' else validators['nfse', doc]
            try:
                schema.assertValid(root)
                if 'IBS/CBS' in label and root.find('.//{*}IBSCBS') is None:
                    raise ValueError('Grupo IBSCBS ausente')
                verify(root, key)
                print(label, env, 'OK')
            except Exception as error:
                failures += 1
                print(label, env, type(error).__name__, str(error)[:260])
        if failures or len(samples) != 14:
            sys.exit(1)


if __name__ == '__main__':
    main()
