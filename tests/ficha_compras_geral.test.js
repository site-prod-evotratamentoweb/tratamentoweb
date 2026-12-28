import test from 'node:test';
import assert from 'node:assert/strict';
import { calcularFichaComprasGeral, calcularMetaPromocional, calcularMetasPromocionaisPorCiclo, calcularFaixaCustoEstimado, sugerirReceitaBebida } from '../scripts_telas/ficha_compras_geral.js';

const ciclos = Array.from({ length: 10 }, (_, index) => ({
    id: `C${index + 1}`,
    custoPorPessoa: '2,00',
    ingredientes: [{ nome: 'Arroz', pesoBruto: '50,0', custo: '2,00' }]
}));

test('soma os 31 dias por ciclo e multiplica pacientes e pessoas adicionais', () => {
    const ficha = calcularFichaComprasGeral({
        mes: '2027-01', pacientes: 8,
        pessoasAdicionais: [{ tipo: 'Funcionários', quantidade: 2 }, { tipo: 'Visitantes', quantidade: 1 }],
        ciclos
    });
    assert.deepEqual(ficha.ciclos.map((item) => item.dias), [4, 3, 3, 3, 3, 3, 3, 3, 3, 3]);
    assert.equal(ficha.pessoas, 11);
    assert.equal(ficha.ciclos[0].subtotalDia, 22);
    assert.equal(ficha.ciclos[0].custoMes, 88);
    assert.equal(ficha.custoTotal, 682);
    assert.equal(ficha.alimentos[0].quantidadePorPessoaMes, 1550);
    assert.equal(ficha.alimentos[0].quantidadeTotal, 17050);
    assert.equal(ficha.alimentos[0].unidade, 'g');
    assert.equal(ficha.alimentos[0].custoTotal, 682);
});

test('recusa custo ausente para não subestimar a compra', () => {
    const invalidos = ciclos.map((item) => ({ ...item }));
    invalidos[1].custoPorPessoa = '';
    assert.throws(() => calcularFichaComprasGeral({ mes: '2027-01', pacientes: 1, ciclos: invalidos }), /C2/);
});

test('converte a infusão em pó de café e água sem duplicar a água da sopa', () => {
    const recipe = sugerirReceitaBebida({ nome: 'café', cafeProntoMl: 100, sourceCount: 1 });
    assert.equal(recipe.cafePoGramas, 7);
    assert.equal(recipe.aguaAdicionadaMl, 100);
    assert.equal(sugerirReceitaBebida({ nome: 'sopa de legumes', sourceCount: 2, aguaNaFichaMl: 125 }).aguaAdicionadaMl, 0);
    const withCoffee = ciclos.map((item) => ({ ...item }));
    withCoffee[0] = {
        id: 'C1', custoPorPessoa: '2,00',
        ingredientes: [{ nome: 'Café sem açúcar infusão', pesoBruto: '100,0', custo: '2,00', preparacao: 'breakfast|café' }]
    };
    const result = calcularFichaComprasGeral({
        mes: '2027-01', pacientes: 1, ciclos: withCoffee,
        receitasBebidas: { 'C1|breakfast|café': recipe }
    });
    assert.equal(result.alimentos.find((item) => item.nome === 'Café, pó, torrado').quantidadeTotal, 28);
    assert.equal(result.alimentos.find((item) => item.nome === 'Água').quantidadeTotal, 400);
    assert.equal(result.avisos.length, 0);
});

test('impede ficha com leite acima do limite diário da instituição', () => {
    const withMilk = ciclos.map((item) => ({ ...item }));
    withMilk[0] = {
        id: 'C1', custoPorPessoa: '2,00',
        ingredientes: [{ nome: 'Leite de vaca integral', pesoBruto: '250,0', custo: '2,00' }]
    };
    assert.throws(() => calcularFichaComprasGeral({
        mes: '2027-01', pacientes: 1, ciclos: withMilk, limiteLeiteMlPessoaDia: 200
    }), /C1 ultrapassa/);
});

test('calcula a meta promocional separada do custo de referência', () => {
    const meta = calcularMetaPromocional({ pessoas: 21, dias: 31, custoTotal: 13521.9 }, 14.97);
    assert.equal(meta.total, 9745.47);
    assert.equal(meta.diferencaReferencia, 3776.43);
});

test('pondera as metas de C1 a C10 pelos dias de uso', () => {
    const metas = { C1: 14.97, C2: 15.32, C3: 14.41, C4: 16.20, C5: 14, C6: 14.80, C7: 14, C8: 14.70, C9: 14, C10: 15.13 };
    const resumo = calcularMetasPromocionaisPorCiclo({
        ciclos: [{ id: 'C1', dias: 4 }, ...Array.from({ length: 9 }, (_, i) => ({ id: `C${i + 2}`, dias: 3 }))],
        pessoas: 21, dias: 31, custoTotal: 13521.9
    }, metas);
    assert.equal(resumo.total, 9608.76);
    assert.equal(resumo.linhas[0].custoMes, 1257.48);
    assert.equal(resumo.diferencaReferencia, 3913.14);
});

test('mantém a faixa estimada proporcional ao custo quando muda o número de pessoas', () => {
    const referencia = { minimo: 9417.36, maximo: 13521.90 };
    assert.deepEqual(calcularFaixaCustoEstimado(13521.90, referencia), referencia);
    assert.deepEqual(calcularFaixaCustoEstimado(27043.80, referencia), { minimo: 18834.72, maximo: 27043.80 });
});
