const numero = (valor) => Number(String(valor).replace(',', '.'));
const formatar = (valor) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(valor);

export function quantidadeTotalInstitucional(quantidadeTexto, pacientes, gramas = 0) {
    const texto = String(quantidadeTexto || '').trim().replace(/^quantidade\s*:\s*/i, '');
    const fator = Math.max(0, Math.trunc(Number(pacientes) || 0));
    const inicial = texto.match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
    if (!inicial) return Number(gramas) > 0 ? `${formatar(Number(gramas) * fator)} g` : texto;

    const resto = inicial[2].replace(/\((\d+(?:[.,]\d+)?)\s*(kg|g|ml|l)\)/gi,
        (_trecho, valor, unidade) => `(${formatar(numero(valor) * fator)} ${unidade})`);
    return `${formatar(numero(inicial[1]) * fator)} ${resto}`.trim();
}
