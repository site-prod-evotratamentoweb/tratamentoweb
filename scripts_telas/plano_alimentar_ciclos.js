export const REFEICOES_CARDAPIO = [
    'breakfast', 'morningSnack', 'lunch', 'afternoonSnack', 'dinner', 'supper'
];

export function obterIdCicloPlano(plano = {}) {
    const explicit = String(plano.id || '').trim().toUpperCase();
    if (/^C(?:10|[1-9])$/.test(explicit)) return explicit;
    const title = String(plano.titulo_exibicao || '');
    const match = title.match(/(?:^|\W)C\s*0?(10|[1-9])(?=\W|$)/i);
    return match ? `C${Number(match[1])}` : '';
}

export function expandirDistribuicaoMensal(monthData, monthKey) {
    const source = monthData && typeof monthData === 'object' ? monthData : {};
    if (Object.keys(source).some((key) => /^\d{1,2}$/.test(key))) return source;
    if (!/^\d{4}-\d{2}$/.test(monthKey)) return {};
    const [year, month] = monthKey.split('-').map(Number);
    const count = new Date(year, month, 0).getDate();
    const dates = {};
    for (let day = 1; day <= count; day++) {
        const cycle = source[`C${((day - 1) % 10) + 1}`];
        if (!cycle || typeof cycle !== 'object') continue;
        dates[String(day)] = Object.fromEntries(REFEICOES_CARDAPIO.map((meal) => [meal, String(cycle[meal] ?? '')]));
    }
    return dates;
}

export function compactarDistribuicaoMensal(dates) {
    const source = dates && typeof dates === 'object' ? dates : {};
    const byCycle = {};
    for (let number = 1; number <= 10; number++) {
        const days = Object.keys(source)
            .filter((day) => /^\d{1,2}$/.test(day) && ((Number(day) - 1) % 10) + 1 === number)
            .sort((a, b) => Number(a) - Number(b));
        if (!days.length) continue;
        byCycle[`C${number}`] = Object.fromEntries(REFEICOES_CARDAPIO
            .map((meal) => [meal, String(source[days[0]]?.[meal] ?? '')]));
    }
    return byCycle;
}

export function encontrarFichaTecnica(fichas, cycleId, monthKey) {
    const entries = Object.entries(fichas && typeof fichas === 'object' ? fichas : {});
    return entries.reverse().find(([, ficha]) => ficha?.id === cycleId && ficha?.mes === monthKey) || null;
}
