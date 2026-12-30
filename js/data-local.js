/**
 * Data de hoje (AAAA-MM-DD) no fuso do aparelho, com dias a mais ou a menos.
 * Não use new Date().toISOString() para isso: a hora é UTC e, depois das 21h no Brasil, já é amanhã.
 */
export function hojeISO(dias = 0) {
    const d = new Date();
    d.setDate(d.getDate() + dias);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
