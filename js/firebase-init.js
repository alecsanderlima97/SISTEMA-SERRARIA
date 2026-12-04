import { initializeApp } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-app.js";
import { getFirestore, collection, addDoc, getDocs, doc, getDoc, updateDoc, deleteDoc, query, where, orderBy, limit, setDoc, onSnapshot, runTransaction } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-firestore.js";
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged, GoogleAuthProvider, signInWithRedirect, signInWithPopup, getRedirectResult, EmailAuthProvider, reauthenticateWithCredential, updatePassword } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyBJBUSmLTTvBriPk4R_Mt4zQq4w9CoP-pk",
  authDomain: "serraria-bcf36.firebaseapp.com",
  projectId: "serraria-bcf36",
  storageBucket: "serraria-bcf36.firebasestorage.app",
  messagingSenderId: "355769974863",
  appId: "1:355769974863:web:68db0137d160ef3a63ea3a",
  measurementId: "G-4RQ1ENFE9S"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);

export async function reautenticarUsuarioAtual(senha) {
    const user = auth.currentUser;
    if (!user?.email) {
        throw new Error('Usuário autenticado não encontrado. Faça login novamente.');
    }
    const senhaLimpa = (senha || '').trim();
    const credential = EmailAuthProvider.credential(user.email, senhaLimpa);
    await reauthenticateWithCredential(user, credential);
    return true;
}

const SENHA_OPERACIONAL_ITERACOES = 120000;

function bytesParaBase64(bytes) {
    let binario = '';
    bytes.forEach(byte => { binario += String.fromCharCode(byte); });
    return btoa(binario);
}

function base64ParaBytes(valor) {
    const binario = atob(valor);
    return Uint8Array.from(binario, caractere => caractere.charCodeAt(0));
}

async function derivarHashSenhaOperacional(senha, saltBase64, iteracoes = SENHA_OPERACIONAL_ITERACOES) {
    const salt = saltBase64 ? base64ParaBytes(saltBase64) : crypto.getRandomValues(new Uint8Array(16));
    const chave = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(senha),
        { name: 'PBKDF2' },
        false,
        ['deriveBits']
    );
    const bits = await crypto.subtle.deriveBits(
        { name: 'PBKDF2', salt, iterations: iteracoes, hash: 'SHA-256' },
        chave,
        256
    );
    return {
        hash: bytesParaBase64(new Uint8Array(bits)),
        salt: saltBase64 || bytesParaBase64(salt),
        iteracoes
    };
}

function compararHashSeguro(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string') return false;
    let diferenca = a.length ^ b.length;
    const tamanho = Math.max(a.length, b.length);
    for (let i = 0; i < tamanho; i += 1) {
        diferenca |= (a.charCodeAt(i % Math.max(1, a.length)) || 0)
            ^ (b.charCodeAt(i % Math.max(1, b.length)) || 0);
    }
    return diferenca === 0;
}

function referenciaSenhaOperacional(user) {
    return doc(db, 'usuarios', user.uid, 'seguranca', 'operacional');
}

export async function salvarSenhaOperacional(senhaAtual, novaSenha, confirmacao) {
    const user = auth.currentUser;
    if (!user) throw new Error('Sessão expirada. Faça login novamente.');
    if (!novaSenha || novaSenha.length < 6) {
        throw new Error('A senha operacional precisa ter no mínimo 6 caracteres.');
    }
    if (novaSenha !== confirmacao) {
        throw new Error('As senhas operacionais não coincidem.');
    }

    const referencia = referenciaSenhaOperacional(user);
    const existente = await getDoc(referencia);
    const dadosExistentes = existente.exists() ? existente.data() : null;
    if (dadosExistentes?.hash) {
        if (!senhaAtual) throw new Error('Informe a senha operacional atual para alterá-la.');
        const tentativa = await derivarHashSenhaOperacional(
            senhaAtual,
            dadosExistentes.salt,
            Number(dadosExistentes.iteracoes) || SENHA_OPERACIONAL_ITERACOES
        );
        if (!compararHashSeguro(tentativa.hash, dadosExistentes.hash)) {
            throw new Error('A senha operacional atual está incorreta.');
        }
    }

    const resultado = await derivarHashSenhaOperacional(novaSenha);
    await setDoc(referencia, {
        hash: resultado.hash,
        salt: resultado.salt,
        iteracoes: resultado.iteracoes,
        atualizadoEm: new Date().toISOString(),
        atualizadoPor: user.uid
    }, { merge: true });
    return true;
}

export async function validarSenhaOperacional(senha) {
    const user = auth.currentUser;
    if (!user) throw new Error('Sessão expirada. Faça login novamente.');
    const existente = await getDoc(referenciaSenhaOperacional(user));
    const dados = existente.exists() ? existente.data() : null;
    if (!dados?.hash || !dados?.salt) {
        const erro = new Error('Configure uma senha operacional em Configurações > Segurança antes de excluir.');
        erro.code = 'operational/not-configured';
        throw erro;
    }
    const tentativa = await derivarHashSenhaOperacional(
        senha || '',
        dados.salt,
        Number(dados.iteracoes) || SENHA_OPERACIONAL_ITERACOES
    );
    if (!compararHashSeguro(tentativa.hash, dados.hash)) {
        const erro = new Error('Senha operacional incorreta.');
        erro.code = 'operational/wrong-password';
        throw erro;
    }
    return true;
}

window.salvarSenhaOperacional = async function() {
    const senhaAtualEl = document.getElementById('senhaOperacionalAtual');
    const novaSenhaEl = document.getElementById('senhaOperacionalNova');
    const confirmarEl = document.getElementById('senhaOperacionalConfirmar');
    const btn = document.getElementById('btnSalvarSenhaOperacional');
    const original = btn?.innerHTML || '';

    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<span class="saw-loader" aria-hidden="true"></span> Salvando...';
    }
    try {
        await salvarSenhaOperacional(
            senhaAtualEl?.value || '',
            novaSenhaEl?.value || '',
            confirmarEl?.value || ''
        );
        if (senhaAtualEl) senhaAtualEl.value = '';
        if (novaSenhaEl) novaSenhaEl.value = '';
        if (confirmarEl) confirmarEl.value = '';
        alert('Senha operacional salva. Ela será solicitada para excluir ou estornar registros protegidos.');
    } catch (error) {
        console.error('Erro ao salvar senha operacional:', error);
        alert(error.message || 'Não foi possível salvar a senha operacional.');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = original || 'Salvar senha operacional';
        }
    }
};

window.confirmarExclusaoComSenha = async function(mensagemConfirmacao = 'Deseja realmente excluir este registro?', mensagemSenha = 'Digite sua senha operacional para confirmar a exclusao:') {
    if (!confirm(mensagemConfirmacao)) return false;

    const senha = prompt(mensagemSenha);
    if (!senha) return false;

    try {
        await validarSenhaOperacional(senha);
        return true;
    } catch (error) {
        console.error('Falha ao validar senha operacional para exclusao:', error);
        alert(`${error.message || 'Não foi possível validar a senha.'} Exclusão cancelada.`);
        return false;
    }
};

const DEFAULT_EMPRESA_ID = 'vanmarte';
const CLOUD_SNAPSHOT_COLLECTIONS = [
    'produtos',
    'clientes',
    'transportes',
    'romaneios',
    'entradas',
    'empreiteiros',
    'mapa_matos',
    'vendas_subprodutos',
    'fechamentos_subprodutos',
    'estoque',
    'estoque_movimentacoes',
    'frotas',
    'frota_abastecimentos',
    'frota_manutencoes',
    'frota_relatos',
    'financeiro_lancamentos',
    'financeiro_relatorios_mensais',
    'contas_receber',
    'fechamentos_salvos',
    'holerites',
    'patio_relatorios',
    'agenda',
    'auditoria_logs',
    'usuarios'
];
const AUDIT_COLLECTION = 'auditoria_logs';
const AUDIT_IGNORED_COLLECTIONS = new Set([
    AUDIT_COLLECTION,
    'backup_snapshots',
    'backup_snapshot_itens'
]);

function getCurrentUserMeta() {
    return window.AppUserContext || {
        uid: auth.currentUser?.uid || null,
        empresaId: DEFAULT_EMPRESA_ID
    };
}

function withTenantMeta(data = {}, isNew = false) {
    const meta = getCurrentUserMeta();
    const now = new Date().toISOString();
    return {
        ...data,
        empresaId: data.empresaId || meta.empresaId || DEFAULT_EMPRESA_ID,
        atualizadoEm: now,
        atualizadoPor: meta.uid || data.atualizadoPor || null,
        ...(isNew ? {
            criadoEm: data.criadoEm || now,
            criadoPor: data.criadoPor || meta.uid || null
        } : {})
    };
}

window.AppTenant = {
    defaultEmpresaId: DEFAULT_EMPRESA_ID,
    getCurrentUserMeta,
    withTenantMeta
};

function prepararResumoAuditoria(data = {}) {
    const resumo = {};
    Object.entries(data || {}).forEach(([key, value]) => {
        if (key === 'items' || key === 'senha' || key === 'password') return;
        if (value === undefined) return;
        if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) {
            resumo[key] = typeof value === 'string' && (value.startsWith('data:') || value.length > 500)
                ? `[texto-removido:${value.length}]`
                : value;
            return;
        }
        if (Array.isArray(value)) {
            resumo[key] = `[lista:${value.length}]`;
            return;
        }
        resumo[key] = '[objeto]';
    });
    return resumo;
}

function removerDadosPesadosFirestore(valor, profundidade = 0) {
    if (valor === null) return valor;
    if (valor === undefined) return null;
    if (typeof valor === 'string') {
        if (valor.startsWith('data:') || valor.length > 200000) return `[anexo-removido:${valor.length}]`;
        return valor;
    }
    if (typeof valor !== 'object') return valor;
    if (profundidade > 8) return '[objeto-profundo]';
    if (Array.isArray(valor)) return valor.map(item => item === undefined ? null : removerDadosPesadosFirestore(item, profundidade + 1));

    const limpo = {};
    Object.entries(valor).forEach(([key, item]) => {
        if (item === undefined) return;
        if ((key === 'dados' || key === 'base64' || key === 'documentoBase64') && typeof item === 'string') {
            limpo[key] = `[anexo-removido:${item.length}]`;
            limpo.possuiArquivoLocal = true;
            return;
        }
        limpo[key] = removerDadosPesadosFirestore(item, profundidade + 1);
    });
    return limpo;
}

async function registrarAuditoria({ acao, colecao, docId, dados = {}, antes = null } = {}) {
    if (!colecao || AUDIT_IGNORED_COLLECTIONS.has(colecao)) return;

    const meta = getCurrentUserMeta();
    const user = auth.currentUser;
    const agora = new Date().toISOString();

    try {
        await addDoc(collection(db, AUDIT_COLLECTION), withTenantMeta({
            acao,
            colecao,
            docId: docId || null,
            usuarioId: meta.uid || user?.uid || null,
            usuarioEmail: user?.email || null,
            dataHora: agora,
            dataHoraEpoch: Date.now(),
            resumo: prepararResumoAuditoria(dados),
            antes: antes ? prepararResumoAuditoria(antes) : null
        }, true));
    } catch (error) {
        console.warn('Nao foi possivel registrar auditoria:', error);
    }
}

async function limparSnapshotsAntigos(maxSnapshots = 10) {
    const snap = await getDocs(query(collection(db, 'backup_snapshots'), orderBy('criadoEmEpoch', 'desc')));
    const docs = snap.docs || [];
    if (docs.length <= maxSnapshots) return;

    const antigos = docs.slice(maxSnapshots);
    for (const backupDoc of antigos) {
        const itensSnap = await getDocs(query(collection(db, 'backup_snapshot_itens'), where('snapshotId', '==', backupDoc.id)));
        for (const itemDoc of itensSnap.docs) {
            await deleteDoc(itemDoc.ref);
        }
        await deleteDoc(backupDoc.ref);
    }
}

async function gerarSnapshotNuvem({ motivo = 'automatico', collections = CLOUD_SNAPSHOT_COLLECTIONS, force = false } = {}) {
    const meta = getCurrentUserMeta();
    const intervalMs = 1000 * 60 * 60 * 24;
    const cacheKey = `orquestrasis_last_cloud_snapshot_at_${meta.empresaId || DEFAULT_EMPRESA_ID}`;
    const ultimo = Number(localStorage.getItem(cacheKey) || 0);
    const agora = Date.now();

    if (!force && ultimo && (agora - ultimo) < intervalMs) {
        return { skipped: true, reason: 'intervalo', nextAllowedAt: ultimo + intervalMs };
    }

    const backupRef = await addDoc(collection(db, 'backup_snapshots'), withTenantMeta({
        motivo,
        criadoEmEpoch: agora,
        totalColecoes: collections.length,
        colecoes: collections,
        status: 'processando'
    }, true));

    try {
        for (const collName of collections) {
            const snap = await getDocs(collection(db, collName));
            const items = [];
            snap.forEach(itemDoc => items.push(removerDadosPesadosFirestore({ id: itemDoc.id, ...itemDoc.data() })));

            await addDoc(collection(db, 'backup_snapshot_itens'), withTenantMeta({
                snapshotId: backupRef.id,
                colecao: collName,
                totalItens: items.length,
                items
            }, true));
        }

        await updateDoc(doc(db, 'backup_snapshots', backupRef.id), withTenantMeta({
            status: 'concluido',
            concluidoEm: new Date(agora).toISOString()
        }, false));

        localStorage.setItem(cacheKey, String(agora));
        await limparSnapshotsAntigos(10);
        return { skipped: false, snapshotId: backupRef.id };
    } catch (error) {
        await updateDoc(doc(db, 'backup_snapshots', backupRef.id), withTenantMeta({
            status: 'erro',
            erro: error?.message || 'Falha ao gerar snapshot'
        }, false));
        throw error;
    }
}

// Helper global para simplificar operações no Firestore em scripts legado
window.FS = {
    async getCollection(collName, queries = []) {
        try {
            let q = collection(db, collName);
            if (queries && queries.length > 0) {
                q = query(q, ...queries);
            }
            const snap = await getDocs(q);
            const results = [];
            snap.forEach(d => results.push({ id: d.id, ...d.data() }));
            return results;
        } catch (err) {
            console.error(`Erro ao obter coleção ${collName}:`, err);
            throw err;
        }
    },
    async getDoc(collName, docId) {
        try {
            const dSnap = await getDoc(doc(db, collName, docId));
            if (dSnap.exists()) return { id: dSnap.id, ...dSnap.data() };
            return null;
        } catch (err) {
            console.error(`Erro ao obter doc ${collName}/${docId}:`, err);
            throw err;
        }
    },
    async setDoc(collName, docId, data) {
        try {
            const dataLimpa = removerDadosPesadosFirestore(data);
            const existente = await getDoc(doc(db, collName, docId));
            await setDoc(doc(db, collName, docId), withTenantMeta(dataLimpa, !existente.exists()));
            await registrarAuditoria({
                acao: existente.exists() ? 'atualizar' : 'criar',
                colecao: collName,
                docId,
                dados: dataLimpa,
                antes: existente.exists() ? existente.data() : null
            });
        } catch (err) {
            console.error(`Erro ao salvar doc ${collName}/${docId}:`, err);
            throw err;
        }
    },
    async addDoc(collName, data) {
        try {
            const dataLimpa = removerDadosPesadosFirestore(data);
            const ref = await addDoc(collection(db, collName), withTenantMeta(dataLimpa, true));
            await registrarAuditoria({ acao: 'criar', colecao: collName, docId: ref.id, dados: dataLimpa });
            return ref.id;
        } catch (err) {
            console.error(`Erro ao adicionar doc em ${collName}:`, err);
            throw err;
        }
    },
    async updateDoc(collName, docId, data) {
        try {
            const dataLimpa = removerDadosPesadosFirestore(data);
            const existente = await getDoc(doc(db, collName, docId));
            await updateDoc(doc(db, collName, docId), withTenantMeta(dataLimpa, false));
            await registrarAuditoria({
                acao: 'atualizar',
                colecao: collName,
                docId,
                dados: dataLimpa,
                antes: existente.exists() ? existente.data() : null
            });
        } catch (err) {
            console.error(`Erro ao atualizar doc ${collName}/${docId}:`, err);
            throw err;
        }
    },
    // Saldo de estoque: sempre le o valor atual do banco e aplica a diferenca numa transacao,
    // para dois aparelhos nao sobrescreverem a baixa um do outro.
    // opcoes: { campos, custoMedioEntrada, minimo, itemBase, absoluto }
    async ajustarQuantidadeEstoque(itemId, delta, opcoes = {}) {
        const ref = doc(db, 'estoque', String(itemId));
        return runTransaction(db, async (transaction) => {
            const snap = await transaction.get(ref);
            const atual = snap.exists() ? snap.data() : { ...(opcoes.itemBase || {}), quantidade: 0 };
            const saldoAnterior = Number(atual.quantidade || 0);
            const quantidade = opcoes.absoluto !== undefined && opcoes.absoluto !== null
                ? Number(opcoes.absoluto)
                : saldoAnterior + Number(delta || 0);
            if (opcoes.minimo !== undefined && quantidade < opcoes.minimo) {
                const erro = new Error('SALDO_INSUFICIENTE');
                erro.saldoAtual = saldoAnterior;
                erro.itemNome = atual.nome || '';
                throw erro;
            }
            const extra = { ...(opcoes.campos || {}) };
            if (opcoes.custoMedioEntrada !== undefined && Number(delta) > 0) {
                const unitarioAnterior = Number(atual.unitario || 0);
                extra.unitario = quantidade > 0
                    ? ((Math.max(saldoAnterior, 0) * unitarioAnterior) + (Number(delta) * Number(opcoes.custoMedioEntrada || 0))) / Math.max(quantidade, Number(delta))
                    : Number(opcoes.custoMedioEntrada || 0);
            }
            const novo = { ...atual, ...extra, id: String(itemId), quantidade, atualizadoEm: new Date().toISOString() };
            transaction.set(ref, withTenantMeta(novo, !snap.exists()));
            return novo;
        });
    },
    async ajustarQuantidadeProduto(produtoId, delta) {
        try {
            const meta = getCurrentUserMeta();
            const prodRef = doc(db, 'produtos', produtoId);
            await runTransaction(db, async (transaction) => {
                const prodSnap = await transaction.get(prodRef);
                if (!prodSnap.exists()) return;

                const atual = Number(prodSnap.data().quantidade || 0);
                const novaQuantidade = Math.max(0, atual + Number(delta || 0));
                transaction.update(prodRef, withTenantMeta({
                    quantidade: novaQuantidade,
                    ultimaMovimentacaoEstoque: {
                        delta: Number(delta || 0),
                        origem: 'romaneio',
                        usuarioId: meta.uid || null,
                        data: new Date().toISOString()
                    }
                }, false));
            });
        } catch (err) {
            console.error(`Erro ao ajustar estoque do produto ${produtoId}:`, err);
            throw err;
        }
    },
    async deleteDoc(collName, docId) {
        try {
            const existente = await getDoc(doc(db, collName, docId));
            await deleteDoc(doc(db, collName, docId));
            await registrarAuditoria({
                acao: 'excluir',
                colecao: collName,
                docId,
                antes: existente.exists() ? existente.data() : null
            });
        } catch (err) {
            console.error(`Erro ao excluir doc ${collName}/${docId}:`, err);
            throw err;
        }
    },
    async gerarSnapshotNuvem(options = {}) {
        try {
            return await gerarSnapshotNuvem(options);
        } catch (err) {
            console.error('Erro ao gerar snapshot em nuvem:', err);
            throw err;
        }
    }
};


// Exportar as funcoes para facilitar os imports nos outros arquivos
export { 
    collection, addDoc, getDocs, doc, getDoc, updateDoc, deleteDoc, query, where, orderBy, limit, setDoc, onSnapshot, runTransaction,
    signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged,
    GoogleAuthProvider, signInWithRedirect, signInWithPopup, getRedirectResult, EmailAuthProvider, reauthenticateWithCredential, updatePassword
};


