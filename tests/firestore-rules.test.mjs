import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { collection, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
const RULES = readFileSync(process.argv[2] || new URL('../firestore.rules', import.meta.url),'utf8');
const env = await initializeTestEnvironment({ projectId: 'demo-serraria', firestore: { rules: RULES, host:'127.0.0.1', port:8089 } });
await env.clearFirestore(); // cada rodada comeca do zero, mesmo com o emulador ja aberto
const users = {
  admin: { cargo:'ADMIN', email:'a@x.com' },
  pendente: { cargo:'PENDENTE', email:'p@x.com' },
  bloqueado: { cargo:'gerente', acessoBloqueado:true, email:'b@x.com' },
  empilha_custom: { cargo:'EMPILHADERISTA', email:'e@x.com', permissoes:{ allowedSections:['view-dashboard'], allowedSubsections:{'view-dashboard':['fluxo-patio']}, writeSections:['view-dashboard'] } },
  empilha_role: { cargo:'EMPILHADERISTA', email:'e2@x.com' },
  romaneio_custom: { cargo:'VENDEDOR', email:'r@x.com', permissoes:{ allowedSections:['view-romaneio-v2'], writeSections:['view-romaneio-v2'] } },
  financeiro_custom: { cargo:'ESCRITORIO', email:'f@x.com', permissoes:{ allowedSections:['view-financeiro','view-dashboard'], writeSections:['view-financeiro'] } },
  frota_custom: { cargo:'MOTORISTA', email:'m@x.com', permissoes:{ allowedSections:['view-frotas'], writeSections:['view-frotas'] } },
  muqueiro: { cargo:'muqueiro', email:'q@x.com' },
  mecanico: { cargo:'mecanico', email:'k@x.com' },
  patrao: { cargo:'patrao', email:'t@x.com' },
  paletes_custom: { cargo:'PALETEIRO', email:'pl@x.com', permissoes:{ allowedSections:['view-paletes'], writeSections:['view-paletes'] } },
  gerente: { cargo:'gerente', email:'g@x.com' },
};
await env.withSecurityRulesDisabled(async c => {
  const db = c.firestore();
  for (const [id,u] of Object.entries(users)) await setDoc(doc(db,'usuarios',id), u);
  for (const col of ['financeiro_lancamentos','funcionarios','patio_relatorios','clientes','produtos','romaneios','transportes','estoque','frotas','frota_relatos','entradas','fechamentos_salvos','contas_receber','configuracoes_sistema','estoque_config','romaneios_paletes','paletes_movimentos'])
    await setDoc(doc(db,col,'d1'), { x:1 });
});
const cases = [
  // [user, op, collection, expected]
  ['anon','r','financeiro_lancamentos',false],
  ['pendente','r','financeiro_lancamentos',false], ['pendente','w','financeiro_lancamentos',false], ['pendente','r','funcionarios',false], ['pendente','r','clientes',false],
  ['bloqueado','r','financeiro_lancamentos',false],
  ['admin','r','financeiro_lancamentos',true], ['admin','w','funcionarios',true],
  ['empilha_custom','r','patio_relatorios',true], ['empilha_custom','w','patio_relatorios',true], ['empilha_custom','r','produtos',true],
  ['empilha_custom','r','financeiro_lancamentos',false], ['empilha_custom','r','funcionarios',false],
  ['empilha_role','r','patio_relatorios',true], ['empilha_role','w','patio_relatorios',true], ['empilha_role','r','financeiro_lancamentos',false],
  ['romaneio_custom','r','clientes',true], ['romaneio_custom','r','produtos',true], ['romaneio_custom','r','transportes',true], ['romaneio_custom','w','patio_relatorios',true], ['romaneio_custom','w','contas_receber',true], ['romaneio_custom','w','produtos',true],
  ['romaneio_custom','r','financeiro_lancamentos',false],
  ['financeiro_custom','r','financeiro_lancamentos',true], ['financeiro_custom','w','financeiro_lancamentos',true], ['financeiro_custom','r','funcionarios',true],
  ['frota_custom','w','frota_relatos',true], ['frota_custom','w','estoque',true], ['frota_custom','w','financeiro_lancamentos',true], ['frota_custom','r','funcionarios',false],
  ['muqueiro','w','entradas',true], ['muqueiro','w','fechamentos_salvos',true], ['muqueiro','r','frotas',true], ['muqueiro','r','financeiro_lancamentos',false],
  ['mecanico','w','frota_relatos',true], ['mecanico','r','funcionarios',false],
  ['patrao','r','financeiro_lancamentos',true], ['patrao','w','financeiro_lancamentos',false],
  ['admin','w','configuracoes_sistema',true], ['muqueiro','r','configuracoes_sistema',true], ['muqueiro','w','configuracoes_sistema',false], ['pendente','r','configuracoes_sistema',false],
  ['frota_custom','w','estoque_config',true], ['romaneio_custom','w','estoque_config',false],
  // modulo paletes
  ['anon','r','romaneios_paletes',false], ['pendente','w','paletes_movimentos',false], ['muqueiro','r','romaneios_paletes',false],
  ['gerente','w','romaneios_paletes',true], ['gerente','w','paletes_movimentos',true],
  ['romaneio_custom','w','romaneios_paletes',true], ['romaneio_custom','w','paletes_movimentos',true],
  ['paletes_custom','w','paletes_movimentos',true], ['paletes_custom','r','romaneios_paletes',false], ['paletes_custom','w','patio_relatorios',false], ['paletes_custom','r','produtos',true],
  ['financeiro_custom','r','romaneios_paletes',true], ['frota_custom','r','romaneios_paletes',false],
];
let fail=0;
for (const [u,op,col,exp] of cases) {
  const ctx = u==='anon' ? env.unauthenticatedContext() : env.authenticatedContext(u, { email: users[u].email });
  const db = ctx.firestore(); const ref = doc(db,col,'d1');
  const p = op==='r' ? getDoc(ref) : setDoc(ref,{x:2},{merge:true});
  try { await (exp?assertSucceeds:assertFails)(p); console.log('ok  ',u,op,col,exp); } catch(e){ fail++; console.log('FAIL',u,op,col,'esperado',exp); }
}
// ---------- cadastro, aprovacao e e-mails fixos ----------
const HOTMAIL='escritoriovanmarte@hotmail.com', GMAIL='escritoriovanmarte@gmail.com', DEV=RULES.match(/token\.email == '([^']+)'/)[1];
const agora=()=>new Date().toISOString();
const como=(uid,email,verificado=false)=>env.authenticatedContext(uid,{ email, email_verified:verificado }).firestore();
const semear=(id,dados)=>env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),'usuarios',id),dados));
const usuario=(db,id)=>doc(db,'usuarios',id);
// exatamente o que as telas gravam hoje
const doFormulario=(email,extra={})=>({ nome:'FULANO', email, cargo:'PENDENTE', acessoStatus:'PENDENTE', acessoBloqueado:false, empresaId:'vanmarte', criadoEm:agora(), ...extra });
const doGoogle=(email,extra={})=>({ nome:'FULANO', email, cargo:'PENDENTE', cargoNormalizado:'PENDENTE', empresaId:'vanmarte', criadoEm:agora(), ...extra });
const gerenteAutomatico=(email)=>({ nome:'ESCRITORIO VANMARTE', email, uid:'x', cargo:'Gerente Geral', cargoNormalizado:'gerente', empresaId:'vanmarte', acessoStatus:'ATIVO', acessoBloqueado:false, permissoes:{ allowedSections:['view-rh'], allowedSubsections:{}, writeSections:['view-rh'], deleteSections:['view-rh'], readOnly:false }, aprovadoAutomaticamente:true, criadoEm:agora(), atualizadoEm:agora() });
async function confere(nome,exp,fn){ try { await (exp?assertSucceeds:assertFails)(fn()); console.log('ok  ',nome,exp); } catch(e){ fail++; console.log('FAIL',nome,'esperado',exp); } }

// cadastro normal continua funcionando
await confere('cadastro pelo formulario',true,()=>setDoc(usuario(como('n1','n1@x.com'),'n1'),doFormulario('n1@x.com')));
await confere('cadastro pelo Google',true,()=>setDoc(usuario(como('n2','n2@x.com',true),'n2'),doGoogle('n2@x.com')));
await confere('cadastro com e-mail em maiusculas no login',true,()=>setDoc(usuario(como('n3','N3@x.com'),'n3'),doFormulario('n3@x.com')));
await confere('pendente atualiza a propria presenca',true,()=>setDoc(usuario(como('n1','n1@x.com'),'n1'),{ online:true, ultimaAtividadeEm:agora(), onlineAtualizadoEm:agora(), ultimoAcessoEm:agora() },{ merge:true }));
await confere('pendente le o proprio perfil',true,()=>getDoc(usuario(como('n1','n1@x.com'),'n1')));
await confere('pendente nao lista usuarios',false,()=>getDocs(collection(como('n1','n1@x.com'),'usuarios')));

// ninguem se promove no cadastro
const golpe=(nome,dados)=>confere('cadastro com '+nome,false,()=>setDoc(usuario(como('g1','g1@x.com'),'g1'),dados));
await golpe('cargoNormalizado admin',doFormulario('g1@x.com',{ cargoNormalizado:'admin' }));
await golpe('cargoNormalizado gerente',doGoogle('g1@x.com',{ cargoNormalizado:'gerente' }));
await golpe('cargo gerente',doFormulario('g1@x.com',{ cargo:'gerente' }));
await golpe('permissoes prontas',doFormulario('g1@x.com',{ permissoes:{ allowedSections:['view-rh'] } }));
await golpe('acesso ATIVO',doFormulario('g1@x.com',{ acessoStatus:'ATIVO' }));
await golpe('outra empresa',doFormulario('g1@x.com',{ empresaId:'outra' }));
await golpe('e-mail de outra pessoa',doFormulario('n1@x.com'));
await golpe('campo extra',doFormulario('g1@x.com',{ aprovadoAutomaticamente:true }));
await confere('cadastro no perfil de outra pessoa',false,()=>setDoc(usuario(como('g1','g1@x.com'),'outro'),doFormulario('g1@x.com')));
await confere('pendente nao muda o proprio cargo',false,()=>updateDoc(usuario(como('n1','n1@x.com'),'n1'),{ cargo:'gerente' }));
await confere('pendente nao muda cargoNormalizado',false,()=>updateDoc(usuario(como('n1','n1@x.com'),'n1'),{ cargoNormalizado:'gerente' }));
await confere('pendente nao troca o e-mail pelo de outro',false,()=>updateDoc(usuario(como('n1','n1@x.com'),'n1'),{ email:DEV }));

// perfil pendente antigo que ja tenha cargoNormalizado de gerente nao vale como administrador
await semear('velho',{ cargo:'PENDENTE', cargoNormalizado:'admin', email:'velho@x.com', empresaId:'vanmarte' });
await confere('pendente com cargoNormalizado admin le funcionarios',false,()=>getDoc(doc(como('velho','velho@x.com'),'funcionarios','d1')));
await confere('pendente com cargoNormalizado admin lista usuarios',false,()=>getDocs(collection(como('velho','velho@x.com'),'usuarios')));

// aprovacao, banimento e reativacao pelo gerente, como na tela de usuarios
const ger=()=>como('gerente','g@x.com');
await confere('gerente lista usuarios',true,()=>getDocs(collection(ger(),'usuarios')));
await confere('gerente aprova cadastro',true,()=>updateDoc(usuario(ger(),'n1'),{ nome:'FULANO', cargo:'VENDEDOR', cargoNormalizado:'vendedor', permissoes:{ allowedSections:['view-clientes'], allowedSubsections:{}, writeSections:['view-clientes'], deleteSections:[], readOnly:false }, empresaId:'vanmarte', atualizadoEm:agora() }));
await confere('aprovado le clientes',true,()=>getDoc(doc(como('n1','n1@x.com'),'clientes','d1')));
await confere('aprovado nao le holerites do RH',false,()=>getDoc(doc(como('n1','n1@x.com'),'funcionarios','d1')));
await confere('gerente faz pre-cadastro',true,()=>setDoc(doc(collection(ger(),'usuarios')),{ nome:'NOVO', email:'novo@x.com', cargo:'gerente', cargoNormalizado:'gerente', permissoes:{ allowedSections:['view-rh'] }, empresaId:'vanmarte', acessoStatus:'ATIVO', acessoBloqueado:false, criadoEm:agora() }));
await confere('gerente bane',true,()=>updateDoc(usuario(ger(),'n1'),{ acessoStatus:'BANIDO', acessoBloqueado:true, bloqueadoEm:agora(), bloqueadoPor:'g@x.com', atualizadoEm:agora() }));
await confere('banido perde o acesso',false,()=>getDoc(doc(como('n1','n1@x.com'),'clientes','d1')));
await confere('gerente libera de novo como pendente',true,()=>updateDoc(usuario(ger(),'n1'),{ cargo:'PENDENTE', cargoNormalizado:'PENDENTE', acessoStatus:'PENDENTE', acessoBloqueado:false, atualizadoEm:agora() }));
for (const c of ['ADMIN','admin','gerente','GERENTE','Gerente Geral','GERENTE GERAL']) { await semear('cargo_'+c,{ cargo:c, email:'c@x.com' }); await confere('cargo '+c+' administra',true,()=>getDocs(collection(como('cargo_'+c,'c@x.com'),'usuarios'))); }
await semear('so_norm',{ cargo:'Diretoria', cargoNormalizado:'gerente', email:'s@x.com' });
await confere('cargoNormalizado gerente definido pelo gerente continua valendo',true,()=>getDocs(collection(como('so_norm','s@x.com'),'usuarios')));

// e-mails fixos do escritorio
for (const [i,e] of [HOTMAIL,GMAIL].entries()) {
  await confere('e-mail fixo '+i+' sem verificar nao vira gerente',false,()=>setDoc(usuario(como('fx'+i,e),'fx'+i),gerenteAutomatico(e)));
  await confere('e-mail fixo '+i+' sem verificar nao le funcionarios',false,()=>getDoc(doc(como('fx'+i,e),'funcionarios','d1')));
  await confere('e-mail fixo '+i+' verificado vira gerente',true,()=>setDoc(usuario(como('fv'+i,e,true),'fv'+i),gerenteAutomatico(e)));
  // conta que ja usa o sistema, com senha e sem verificar: nada muda
  for (const cargo of ['gerente','Gerente Geral','Proprietario']) {
    const id='ja'+i+cargo; await semear(id,{ cargo, email:e, empresaId:'vanmarte' });
    await confere('conta fixa '+i+' em uso ('+cargo+') le funcionarios',true,()=>getDoc(doc(como(id,e),'funcionarios','d1')));
    await confere('conta fixa '+i+' em uso ('+cargo+') regrava o cargo no login',true,()=>updateDoc(usuario(como(id,e),id),{ cargo:'gerente' }));
    await confere('conta fixa '+i+' em uso ('+cargo+') lista usuarios',true,()=>getDocs(collection(como(id,e),'usuarios')));
  }
}

// limite de 1.000 expressoes por consulta: estes acessos sao os que chegam mais perto dele
await semear('estoquista',{ cargo:'estoquista', email:'est@x.com', empresaId:'vanmarte' });
for (const c of ['estoque_movimentacoes','frota_abastecimentos','frota_manutencoes']) await env.withSecurityRulesDisabled(x=>setDoc(doc(x.firestore(),c,'d1'),{ x:1, empresaId:'vanmarte' }));
for (const c of ['estoque','estoque_movimentacoes','frotas','frota_abastecimentos','frota_manutencoes']) await confere('estoquista le '+c,true,()=>getDoc(doc(como('estoquista','est@x.com'),c,'d1')));
await semear('indicadores',{ cargo:'ESCRITORIO', email:'ind@x.com', empresaId:'vanmarte', permissoes:{ allowedSections:['view-dashboard'], allowedSubsections:{ 'view-dashboard':['indicadores'] }, writeSections:[], deleteSections:[] } });
for (const c of ['estoque','financeiro_lancamentos','contas_receber','funcionarios']) await confere('indicadores do Inicio leem '+c,true,()=>getDoc(doc(como('indicadores','ind@x.com'),c,'d1')));
await confere('indicadores do Inicio nao leem holerites',false,()=>getDoc(doc(como('indicadores','ind@x.com'),'holerites','d1')));

// Central Admin do desenvolvedor
await semear('dev',{ cargo:'PENDENTE', email:DEV, empresaId:'vanmarte' });
await confere('Central com e-mail verificado lista usuarios',true,()=>getDocs(collection(como('dev',DEV,true),'usuarios')));
await confere('Central sem e-mail verificado nao lista usuarios',false,()=>getDocs(collection(como('dev2',DEV),'usuarios')));

console.log('falhas:',fail); await env.cleanup(); process.exit(fail?1:0);
