/**
 * Endereços que mudam entre ambientes. No Render, VITE_API_URL é definido no painel do Static Site
 * e entra no build; localmente, vale a API em 127.0.0.1:3000.
 */
export const API_URL: string = import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:3000'

export const REPOSITORY_URL = 'https://github.com/nicosikmoraes/motor-calculo-icms'

/**
 * O instalador Windows é anexado à release pela esteira windows.yml (job "publicar"), sempre com este
 * nome fixo; assim o link baixa direto a versão mais recente.
 */
export const DOWNLOAD_URL: string = import.meta.env.VITE_DOWNLOAD_URL ?? `${REPOSITORY_URL}/releases/latest/download/ContabiliNico-Setup-x64.exe`
