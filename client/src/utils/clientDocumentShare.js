import Swal from './swal.jsx';
import { exportClientJpg, shareClientJpg } from './printUtils';

export async function shareClientDocument(loadDocument, apiBaseUrl, documentName) {
    let prepared;
    while (!prepared) {
        Swal.fire({
            title: 'Preparando imagens…',
            allowOutsideClick: false,
            allowEscapeKey: false,
            didOpen: () => Swal.showLoading()
        });
        try {
            prepared = await exportClientJpg(await loadDocument(), apiBaseUrl, { prepareOnly: true });
        } catch {
            const retry = await Swal.fire({
                title: 'Falha ao preparar as imagens', text: `Não foi possível gerar as imagens do ${documentName}.`,
                icon: 'error', showCancelButton: true, confirmButtonText: 'Tentar novamente', cancelButtonText: 'Fechar'
            });
            if (!retry.isConfirmed) return;
        }
    }

    const confirmation = await Swal.fire({
        title: prepared.count > 1 ? `${prepared.count} imagens prontas` : 'Imagem pronta',
        text: 'Escolha o WhatsApp ou outro aplicativo no menu de compartilhamento.',
        icon: 'success', showCancelButton: true, confirmButtonText: 'Compartilhar agora', cancelButtonText: 'Fechar',
        showLoaderOnConfirm: true, allowOutsideClick: () => !Swal.isLoading(),
        preConfirm: async () => {
            try {
                return await shareClientJpg(prepared);
            } catch (error) {
                Swal.showValidationMessage(error?.code === 'SHARE_UNSUPPORTED'
                    ? 'Abra o sistema no celular para compartilhar as imagens.'
                    : 'Não foi possível abrir o compartilhamento. Tente novamente.');
                return false;
            }
        }
    });
    if (confirmation.value?.mode === 'shared') {
        Swal.fire({ title: 'Compartilhado!', icon: 'success', showConfirmButton: false, timer: 1400 });
    }
}
