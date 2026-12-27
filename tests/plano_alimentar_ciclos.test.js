import test from 'node:test';
import assert from 'node:assert/strict';
import {
    obterIdCicloPlano,
    compactarDistribuicaoMensal,
    expandirDistribuicaoMensal,
    encontrarFichaTecnica
} from '../scripts_telas/plano_alimentar_ciclos.js';

test('vincula o ID do ciclo sem confundir com a chave do plano', () => {
    assert.equal(obterIdCicloPlano({ id: '23-12-2026_15:39h', titulo_exibicao: 'Cardápio C2 (02,12,22)' }), 'C2');
    assert.equal(obterIdCicloPlano({ id: 'C10', titulo_exibicao: 'Cardápio C10 (10,20,30)' }), 'C10');
});

test('guarda uma versão por C e a repete nos dias do ciclo', () => {
    const first = { breakfast: 'Café com leite\nPão integral com manteiga\n', lunch: 'Sobremesa: melão picado\n' };
    const changed = { breakfast: 'Outro café\n', lunch: 'Outra fruta\n' };
    const compact = compactarDistribuicaoMensal({ 2: first, 12: changed, 22: changed });
    assert.deepEqual(Object.keys(compact), ['C2']);
    assert.equal(compact.C2.breakfast, first.breakfast);
    assert.equal(compact.C2.lunch, first.lunch);
    assert.equal(compact.C2.dias_excecao, undefined);
    const expanded = expandirDistribuicaoMensal(compact, '2027-01');
    for (const day of [2, 12, 22]) assert.equal(expanded[String(day)].lunch, first.lunch);
});

test('localiza a ficha pelo ID e mês, independentemente da chave temporal', () => {
    const fichas = {
        '2026-12-27T12:00:00Z_C2': { id: 'C2', mes: '2027-01' },
        '2026-12-27T12:01:00Z_C3': { id: 'C3', mes: '2027-01' }
    };
    assert.equal(encontrarFichaTecnica(fichas, 'C2', '2027-01')?.[1]?.id, 'C2');
    assert.equal(encontrarFichaTecnica(fichas, 'C2', '2027-02'), null);
});
