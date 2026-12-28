export function numeroFichaCompras(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
    const text = String(value ?? '').trim();
    if (!text) return NaN;
    return Number(text.includes(',') ? text.replace(/\./g, '').replace(',', '.') : text);
}

export function unidadeCompraAlimento(nome, quantidadeTexto = '') {
    const normalized = String(nome || '').trim().toLocaleLowerCase('pt-BR');
    const declaredVolume = !/^iogurte\b/.test(normalized)
        && /\b(mililitro|litro|ml)\b/i.test(String(quantidadeTexto));
    const beverage = normalized === 'café sem açúcar infusão';
    const liquid = declaredVolume || beverage || normalized === 'água'
        || /^leite de vaca (integral|desnatado)(?!.*pó)/.test(normalized)
        || /suco concentrado envasado/.test(normalized);
    return { unidade: liquid ? 'ml' : 'g', bebidaPronta: beverage, volumeEstimado: liquid && !declaredVolume };
}

export function sugerirReceitaBebida(preparacao) {
    const cafe = Number(preparacao.cafeProntoMl) || 0;
    const soup = /^sopa\b/i.test(String(preparacao.nome));
    const juice = /^suco\b/i.test(String(preparacao.nome));
    const extraWater = cafe > 0 ? cafe : soup && preparacao.sourceCount && !preparacao.aguaNaFichaMl ? 125 : juice ? 0 : 0;
    return {
        volumeProntoMl: soup ? '' : preparacao.volumeSugestao || '',
        aguaAdicionadaMl: extraWater,
        cafePoGramas: cafe > 0 ? Math.round(cafe * 7) / 100 : '',
        origem: cafe > 0 ? 'estimativa-emater' : soup && preparacao.sourceCount ? 'estimativa-ministerio-saude' : 'conforme-ficha'
    };
}

export function calcularMetaPromocional({ pessoas, dias, custoTotal }, valorPorPessoaDia) {
    const valor = numeroFichaCompras(valorPorPessoaDia);
    if (!Number.isFinite(valor) || valor < 0 || !Number.isInteger(pessoas) || pessoas < 0 || !Number.isInteger(dias) || dias < 0) {
        throw new Error('Meta promocional inválida.');
    }
    const total = Math.round(valor * 100) * pessoas * dias / 100;
    return { valorPorPessoaDia: Math.round(valor * 100) / 100, total, diferencaReferencia: Math.round((custoTotal - total) * 100) / 100 };
}

export function calcularMetasPromocionaisPorCiclo({ ciclos, pessoas, dias, custoTotal }, valoresPorCiclo) {
    if (!valoresPorCiclo || typeof valoresPorCiclo !== 'object') throw new Error('Metas por cardapio ausentes.');
    const linhas = ciclos.map((ciclo) => {
        const valor = numeroFichaCompras(valoresPorCiclo[ciclo.id]);
        if (!Number.isFinite(valor) || valor <= 0) throw new Error(`Meta promocional invalida para ${ciclo.id}.`);
        const centavos = Math.round(valor * 100);
        return {
            id: ciclo.id,
            dias: ciclo.dias,
            valorPorPessoaDia: centavos / 100,
            subtotalDia: centavos * pessoas / 100,
            custoMes: centavos * pessoas * ciclo.dias / 100
        };
    });
    const total = linhas.reduce((sum, item) => sum + item.custoMes, 0);
    const weightedDays = ciclos.reduce((sum, ciclo) => sum + ciclo.dias, 0);
    if (weightedDays !== dias) throw new Error('Dias dos cardapios nao fecham com o mes.');
    return {
        linhas,
        total: Math.round(total * 100) / 100,
        mediaPorPessoaDia: pessoas && dias ? Math.round(total / pessoas / dias * 100) / 100 : 0,
        diferencaReferencia: Math.round((custoTotal - total) * 100) / 100
    };
}

export function calcularFaixaCustoEstimado(custoTotal, faixaReferencia) {
    const minimo = numeroFichaCompras(faixaReferencia?.minimo);
    const maximo = numeroFichaCompras(faixaReferencia?.maximo);
    if (!Number.isFinite(custoTotal) || custoTotal < 0 || !Number.isFinite(minimo)
        || !Number.isFinite(maximo) || minimo < 0 || maximo <= 0 || minimo > maximo) {
        throw new Error('Faixa de custo estimado inválida.');
    }
    return {
        minimo: Math.round(custoTotal * minimo / maximo * 100) / 100,
        maximo: Math.round(custoTotal * 100) / 100
    };
}

export function calcularFichaComprasGeral({ mes, pacientes, pessoasAdicionais = [], receitasBebidas = {}, ciclos, limiteLeiteMlPessoaDia = null }) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) throw new Error('Mês inválido.');
    const [ano, numeroMes] = mes.split('-').map(Number);
    const totalDias = new Date(ano, numeroMes, 0).getDate();
    if (!Number.isInteger(pacientes) || pacientes < 0) throw new Error('Quantidade de pacientes inválida.');
    const adicionais = pessoasAdicionais.map((entry) => ({
        tipo: String(entry.tipo || '').trim(),
        quantidade: Number(entry.quantidade)
    }));
    if (adicionais.some((entry) => !entry.tipo || !Number.isInteger(entry.quantidade) || entry.quantidade < 0)) {
        throw new Error('Informe o tipo e a quantidade de cada grupo adicional.');
    }
    const pessoas = pacientes + adicionais.reduce((sum, entry) => sum + entry.quantidade, 0);
    const byCycle = new Map(ciclos.map((entry) => [entry.id, entry]));
    const diasPorCiclo = new Map();
    for (let dia = 1; dia <= totalDias; dia++) {
        const id = `C${((dia - 1) % 10) + 1}`;
        if (!byCycle.has(id)) throw new Error(`Cardápio ${id} sem plano ou ficha técnica.`);
        diasPorCiclo.set(id, (diasPorCiclo.get(id) || 0) + 1);
    }

    const alimentos = new Map();
    const avisos = new Set();
    const addFood = (nome, quantidade, unidade, custoCentavos, dias, pessoas, bebidaPronta = false, volumeEstimado = false) => {
        const key = nome.toLocaleLowerCase('pt-BR');
        const aggregate = alimentos.get(key) || {
            nome, unidade, bebidaPronta, volumeEstimado: false,
            quantidadePorPessoaMes: 0, quantidadeTotal: 0, custoTotalCentavos: 0
        };
        if (aggregate.unidade !== unidade) throw new Error(`Unidades incompatíveis para ${nome}.`);
        aggregate.volumeEstimado ||= volumeEstimado;
        aggregate.quantidadePorPessoaMes += quantidade * dias;
        aggregate.quantidadeTotal += quantidade * dias * pessoas;
        aggregate.custoTotalCentavos += custoCentavos * dias * pessoas;
        alimentos.set(key, aggregate);
    };
    let custoTotalCentavos = 0;
    const resumoCiclos = [...diasPorCiclo].map(([id, dias]) => {
        const ciclo = byCycle.get(id);
        const custoPorPessoa = numeroFichaCompras(ciclo.custoPorPessoa);
        if (!Number.isFinite(custoPorPessoa) || custoPorPessoa < 0) throw new Error(`Custo diário inválido em ${id}.`);
        const custoPessoaCentavos = Math.round(custoPorPessoa * 100);
        const subtotalDiaCentavos = custoPessoaCentavos * pessoas;
        const custoMesCentavos = subtotalDiaCentavos * dias;
        custoTotalCentavos += custoMesCentavos;
        let ingredientesCentavos = 0;
        let leiteMlPorPessoaDia = 0;
        for (const item of ciclo.ingredientes || []) {
            const nome = String(item.nome || '').trim();
            const pesoBruto = numeroFichaCompras(item.pesoBruto);
            const custo = numeroFichaCompras(item.custo);
            if (!nome || !Number.isFinite(pesoBruto) || pesoBruto < 0 || !Number.isFinite(custo) || custo < 0) {
                throw new Error(`Ingrediente incompleto em ${id}: ${nome || 'sem nome'}.`);
            }
            const custoItemCentavos = Math.round(custo * 100);
            ingredientesCentavos += custoItemCentavos;
            const unit = unidadeCompraAlimento(nome, item.quantidadeTexto);
            if (/^leite de vaca integral$/i.test(nome)) leiteMlPorPessoaDia += pesoBruto;
            const receita = receitasBebidas[`${id}|${item.preparacao}`] || {};
            if (unit.bebidaPronta) {
                const po = receita.cafePoGramas === '' || receita.cafePoGramas == null ? NaN : numeroFichaCompras(receita.cafePoGramas);
                if (Number.isFinite(po) && po > 0) {
                    const water = numeroFichaCompras(receita.aguaAdicionadaMl);
                    if (!Number.isFinite(water) || water <= 0) throw new Error(`Informe a água (ml) para preparar o café em ${id}.`);
                    addFood(nome, pesoBruto, 'ml', 0, dias, pessoas, true, unit.volumeEstimado);
                    addFood('Café, pó, torrado', po, 'g', custoItemCentavos, dias, pessoas);
                } else {
                    addFood(nome, pesoBruto, 'ml', custoItemCentavos, dias, pessoas, true, unit.volumeEstimado);
                    avisos.add(`${id}: informar café em pó (g) e água (ml) por porção para converter a infusão em insumo de compra.`);
                }
            } else {
                addFood(nome, pesoBruto, unit.unidade, custoItemCentavos, dias, pessoas, unit.bebidaPronta, unit.volumeEstimado);
            }
        }
        for (const [key, receita] of Object.entries(receitasBebidas)) {
            if (!key.startsWith(`${id}|`)) continue;
            const agua = receita.aguaAdicionadaMl === '' || receita.aguaAdicionadaMl == null ? 0 : numeroFichaCompras(receita.aguaAdicionadaMl);
            if (!Number.isFinite(agua) || agua < 0) throw new Error(`Água adicional inválida em ${id}.`);
            if (agua > 0) addFood('Água', agua, 'ml', 0, dias, pessoas);
        }
        for (const bebida of ciclo.bebidas || []) {
            const receita = receitasBebidas[bebida.key] || {};
            if (/^sopa\b/i.test(bebida.nome) && !bebida.sourceCount) {
                avisos.add(`${id}: a sopa está sem ingredientes correspondentes no plano; cadastrar antes de comprar.`);
            }
            if (/^suco\b/i.test(bebida.nome) && !bebida.aguaNaFichaMl && (receita.aguaAdicionadaMl == null || receita.aguaAdicionadaMl === '')) {
                avisos.add(`${id}: confirmar se ${bebida.nome} precisa de água; informe o volume ou 0 ml.`);
            }
        }
        if (limiteLeiteMlPessoaDia != null && leiteMlPorPessoaDia > limiteLeiteMlPessoaDia + 0.001) {
            throw new Error(`${id} ultrapassa o limite de ${limiteLeiteMlPessoaDia} ml de leite por pessoa e dia.`);
        }
        if (ingredientesCentavos !== custoPessoaCentavos) {
            throw new Error(`Os custos dos ingredientes não fecham com o custo total de ${id}.`);
        }
        return {
            id,
            dias,
            leiteMlPorPessoaDia,
            custoPorPessoa,
            subtotalDia: subtotalDiaCentavos / 100,
            custoMes: custoMesCentavos / 100
        };
    });
    return {
        mes,
        dias: totalDias,
        pacientes,
        pessoasAdicionais: adicionais,
        pessoas,
        limiteLeiteMlPessoaDia,
        receitasBebidas,
        avisos: [...avisos],
        datasReferenciaPrecos: [...new Set(ciclos.map((item) => String(item.dataPrecos || '').trim()).filter(Boolean))],
        ciclos: resumoCiclos,
        alimentos: [...alimentos.values()]
            .map(({ custoTotalCentavos: cents, ...item }) => ({ ...item, custoTotal: cents / 100 }))
            .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
        custoTotal: custoTotalCentavos / 100
    };
}
