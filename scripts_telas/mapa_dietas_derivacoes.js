import { db, doc, getDoc, setDoc } from '../0_firebase_api_config.js';

const MAPA_REF = () => doc(db, 'mapas_dietas_derivacoes', 'institucional');
const CAMPOS = [
    ['tipo', 'Dieta / preparo a servir', 'Ex.: cardápio geral com adaptação de preparo'],
    ['naoOfertar', 'Não ofertar do cardápio base', 'Informe apenas os alimentos ou preparações'],
    ['substituicao', 'Substituir por', 'Preparação ou alimento substituto'],
    ['preparacaoBase', 'Preparação-base', 'Preparação do cardápio que será adaptada'],
    ['consistencia', 'Consistência a entregar', 'Ex.: pastosa, branda ou líquida'],
    ['instrucoes', 'Instruções de preparo e entrega', 'Descreva a ação da cozinha, sem motivo clínico']
];

function escapar(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, (caractere) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[caractere]);
}

export class MapaDietasDerivacoes {
    constructor({ pacientes, organizacao, profissional }) {
        this.pacientes = pacientes.filter((paciente) => paciente.status_ativo_login === true)
            .sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'));
        this.organizacao = organizacao;
        this.profissional = profissional;
        this.registros = {};
        this.alterado = false;
        this.modal = null;
    }

    async abrir() {
        const snapshot = await getDoc(MAPA_REF());
        this.registros = snapshot.exists() ? snapshot.data().registros || {} : {};
        this.renderizar();
    }

    renderizar() {
        document.getElementById('modalMapaDietasDerivacoes')?.remove();
        const modal = document.createElement('div');
        modal.id = 'modalMapaDietasDerivacoes';
        modal.style.cssText = 'position:fixed;inset:0;z-index:15000;background:rgba(15,23,42,.7);display:flex;align-items:center;justify-content:center;padding:12px;';
        modal.innerHTML = `<section role="dialog" aria-modal="true" aria-labelledby="tituloMapaDietas" style="width:min(1100px,100%);max-height:calc(100vh - 24px);display:flex;flex-direction:column;background:white;border-radius:14px;overflow:hidden;color:#1e293b;">
            <header style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 18px;background:#1a237e;color:white;">
                <h2 id="tituloMapaDietas" style="margin:0;font-size:19px;">Mapa de Dietas e Derivações</h2>
                <button type="button" data-action="fechar" aria-label="Fechar" style="border:0;border-radius:8px;background:#ffffff22;color:white;padding:7px 12px;cursor:pointer;">Fechar</button>
            </header>
            <div style="overflow:auto;padding:16px;">
                <p style="margin:0 0 10px;line-height:1.45;">Selecione os pacientes que precisam de adaptação do cardápio e registre somente o que a cozinha deve preparar, substituir, não ofertar ou entregar. Confira cada orientação com a prescrição vigente.</p>
                <aside style="padding:10px 12px;margin-bottom:12px;border-left:4px solid #b45309;background:#fffbeb;font-size:13px;line-height:1.5;"><strong>Privacidade:</strong> não registre doenças, diagnósticos, alergias como justificativa, histórico clínico ou motivos da dieta. O material impresso deve ficar somente em área interna acessível à equipe autorizada; recolha as versões antigas.</aside>
                <div data-pacientes style="display:grid;gap:10px;"></div>
                <label style="display:flex;align-items:flex-start;gap:8px;margin:14px 0;font-size:13px;line-height:1.45;"><input type="checkbox" data-privacidade style="margin-top:3px;"> Confirmo que os campos contêm apenas instruções necessárias ao preparo e à entrega, sem diagnóstico ou motivo clínico.</label>
                <p data-status aria-live="polite" style="font-size:13px;color:#475569;"></p>
            </div>
            <footer style="display:flex;justify-content:flex-end;gap:8px;padding:12px 16px;border-top:1px solid #e2e8f0;">
                <button type="button" data-action="salvar" style="padding:10px 14px;border:0;border-radius:8px;background:#0f766e;color:white;font-weight:700;cursor:pointer;">Salvar mapa</button>
                <button type="button" data-action="imprimir" style="padding:10px 14px;border:0;border-radius:8px;background:#1a237e;color:white;font-weight:700;cursor:pointer;">Abrir PDF para impressão</button>
            </footer>
        </section>`;
        const lista = modal.querySelector('[data-pacientes]');
        for (const paciente of this.pacientes) {
            const registro = this.registros[paciente.login] || {};
            const card = document.createElement('section');
            card.dataset.login = paciente.login;
            card.style.cssText = 'border:1px solid #cbd5e1;border-radius:10px;padding:10px 12px;background:#f8fafc;';
            card.innerHTML = `<label style="display:flex;align-items:center;gap:8px;font-weight:700;cursor:pointer;"><input type="checkbox" data-selecionado> <span data-nome></span><small data-leito style="margin-left:auto;color:#64748b;font-weight:400;"></small></label>
                <div data-campos style="display:none;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:9px;margin-top:12px;"></div>`;
            card.querySelector('[data-nome]').textContent = paciente.nome || paciente.login;
            card.querySelector('[data-leito]').textContent = paciente.leito ? `Leito ${paciente.leito}` : 'Leito não informado';
            const selecionado = card.querySelector('[data-selecionado]');
            selecionado.checked = Boolean(this.registros[paciente.login]);
            const campos = card.querySelector('[data-campos]');
            campos.style.display = selecionado.checked ? 'grid' : 'none';
            for (const [chave, rotulo, ajuda] of CAMPOS) {
                const label = document.createElement('label');
                label.style.cssText = 'display:grid;gap:4px;font-size:12px;font-weight:700;color:#334155;';
                label.textContent = rotulo;
                const input = document.createElement(chave === 'instrucoes' ? 'textarea' : 'input');
                input.dataset.campo = chave;
                input.placeholder = ajuda;
                input.maxLength = chave === 'instrucoes' ? 400 : 180;
                input.value = registro[chave] || '';
                input.style.cssText = 'width:100%;box-sizing:border-box;padding:8px;border:1px solid #cbd5e1;border-radius:7px;font:13px Arial,sans-serif;';
                if (input.tagName === 'TEXTAREA') input.rows = 2;
                label.append(input);
                campos.append(label);
                input.addEventListener('input', () => { this.alterado = true; });
            }
            selecionado.addEventListener('change', () => {
                campos.style.display = selecionado.checked ? 'grid' : 'none';
                this.alterado = true;
                this.atualizarStatus();
            });
            lista.append(card);
        }
        modal.querySelector('[data-action="fechar"]').addEventListener('click', () => this.fechar());
        modal.querySelector('[data-action="salvar"]').addEventListener('click', () => void this.salvar());
        modal.querySelector('[data-action="imprimir"]').addEventListener('click', () => void this.imprimir());
        document.getElementById('app').append(modal);
        this.modal = modal;
        this.atualizarStatus();
    }

    fechar() {
        if (this.alterado && !confirm('Há alterações não salvas. Deseja fechar o mapa?')) return;
        this.modal?.remove();
        this.modal = null;
    }

    atualizarStatus(mensagem = '') {
        if (!this.modal) return;
        const quantidade = this.modal.querySelectorAll('[data-selecionado]:checked').length;
        this.modal.querySelector('[data-status]').textContent = mensagem || `${quantidade} paciente(s) selecionado(s) para o mapa.`;
    }

    coletarRegistros() {
        if (!this.modal.querySelector('[data-privacidade]').checked) {
            throw new Error('Confirme que os registros contêm somente instruções necessárias, sem motivo clínico.');
        }
        const registros = {};
        for (const card of this.modal.querySelectorAll('[data-login]')) {
            if (!card.querySelector('[data-selecionado]').checked) continue;
            const registro = {};
            for (const input of card.querySelectorAll('[data-campo]')) {
                registro[input.dataset.campo] = input.value.trim();
            }
            if (!registro.tipo || !CAMPOS.slice(1).some(([chave]) => registro[chave])) {
                const paciente = this.pacientes.find((item) => item.login === card.dataset.login);
                throw new Error(`Informe a dieta e ao menos uma adaptação para ${paciente?.nome || card.dataset.login}.`);
            }
            registros[card.dataset.login] = registro;
        }
        if (new TextEncoder().encode(JSON.stringify(registros)).length > 850000) {
            throw new Error('O mapa excede o limite de tamanho do documento. Divida os registros antes de salvar.');
        }
        return registros;
    }

    async salvar() {
        try {
            const registros = this.coletarRegistros();
            if (!this.alterado) return true;
            const button = this.modal.querySelector('[data-action="salvar"]');
            button.disabled = true;
            try {
                await setDoc(MAPA_REF(), {
                    versao: 1,
                    registros,
                    atualizadoEm: new Date().toISOString(),
                    atualizadoPor: this.profissional
                });
            } finally { button.disabled = false; }
            this.registros = registros;
            this.alterado = false;
            this.atualizarStatus('Mapa salvo. Confira a prescrição vigente antes de imprimir.');
            return true;
        } catch (error) {
            this.atualizarStatus(`Não foi possível salvar: ${error?.message || 'erro desconhecido'}`);
            return false;
        }
    }

    async imprimir() {
        let janela;
        try {
            const registros = this.coletarRegistros();
            if (!Object.keys(registros).length) throw new Error('Selecione ao menos um paciente antes de imprimir.');
            janela = window.open('', '_blank');
            if (!janela) throw new Error('Permita pop-ups para abrir o PDF.');
            if (this.alterado && !await this.salvar()) {
                janela.close();
                return;
            }
            const pacientes = this.pacientes.filter((paciente) => this.registros[paciente.login]);
            const linhas = pacientes.map((paciente) => {
                const registro = this.registros[paciente.login];
                return `<tr><td><strong>${escapar(paciente.nome || 'Paciente')}</strong><br><small>Leito: ${escapar(paciente.leito || 'não informado')}</small></td>${CAMPOS.map(([chave]) => `<td>${escapar(registro[chave] || '—')}</td>`).join('')}</tr>`;
            }).join('');
            const hoje = new Date().toLocaleString('pt-BR');
            janela.document.open();
            janela.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Mapa de Dietas e Derivações</title><style>@page{size:A4 landscape;margin:8mm}body{font:11px Arial,sans-serif;color:#172554;margin:0}h1{font-size:19px;margin:0 0 5px}p{line-height:1.4}table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border:1px solid #cbd5e1;padding:6px;vertical-align:top;text-align:left;overflow-wrap:anywhere}th{background:#eef2ff}small{color:#475569}.note{margin:10px 0;font-size:10px}.privacy{border-top:1px solid #94a3b8;padding-top:7px;font-size:10px}tr{break-inside:avoid}@media print{thead{display:table-header-group}}</style></head><body><h1>Mapa de Dietas e Derivações</h1><p>${escapar(this.organizacao)} · Emitido em ${escapar(hoje)} · ${pacientes.length} paciente(s) com adaptação</p><p class="note"><strong>Uso interno da cozinha.</strong> Conferir com a prescrição e o prontuário vigentes antes do preparo e da entrega. Não inferir condutas de campos vazios.</p><table><thead><tr><th>Paciente / leito</th>${CAMPOS.map(([, rotulo]) => `<th>${escapar(rotulo)}</th>`).join('')}</tr></thead><tbody>${linhas}</tbody></table><p class="privacy"><strong>LGPD:</strong> Este documento está de acordo com os princípios de finalidade, necessidade e segurança da Lei nº 13.709/2018 quando preenchido apenas com orientações operacionais e mantido sob acesso restrito: identifica apenas o paciente e as ações necessárias à cozinha, sem campo para diagnósticos ou motivos clínicos. Sua utilização de acordo com a LGPD exige conteúdo sem justificativas clínicas, acesso restrito à equipe autorizada, afixação apenas em área interna e recolhimento das versões substituídas.</p><script>window.addEventListener('load',()=>setTimeout(()=>window.print(),250));<\/script></body></html>`);
            janela.document.close();
        } catch (error) {
            janela?.close();
            this.atualizarStatus(`Não foi possível imprimir: ${error?.message || 'erro desconhecido'}`);
        }
    }
}
