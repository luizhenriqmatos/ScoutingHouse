import {useEffect} from 'react'
import {Activity,ArrowDown,ArrowRight,ArrowUpRight,CalendarDays,Check,ClipboardCheck,FileText,LockKeyhole,Smartphone,Swords,WifiOff} from 'lucide-react'
import {ScoutDemo} from './ScoutDemo'
import {LoadDemo} from './LoadDemo'
import './site.css'

const APP='/app'
const SIGNUP='/app?cadastro=1'
const NAV=[['#recursos','Produto'],['#demo','Demo PSE'],['#como-funciona','Como funciona'],['#faq','Dúvidas']]
const PAIN=[
 {index:'01',problem:'Lances anotados em lugares diferentes.',answer:'Um scout por partida, com observadores por setor e correções registradas.',icon:Swords},
 {index:'02',problem:'Esforço dos atletas disperso em mensagens.',answer:'PSE individual por link, minutos e carga calculada na rotina da comissão.',icon:Activity},
 {index:'03',problem:'Relatórios montados às pressas depois do jogo.',answer:'Ações confirmadas viram estatísticas, destaques e relatório pós-jogo.',icon:FileText},
]
const FAQ=[
 ['É preciso instalar um aplicativo?','Não. O ScoutHouse abre no navegador do celular ou computador. Para operar o scout com conexão instável, entre e prepare o navegador e a partida antes de ir a campo.'],
 ['E se a internet cair durante a partida?','O registro ao vivo usa uma fila local de ações. Quando a conexão volta, os lances podem ser sincronizados; antes do encerramento, os observadores devem confirmar a sincronização. O armazenamento do aparelho pode falhar, portanto é importante manter contingência e testar o fluxo antes do jogo.'],
 ['Como é calculada a carga de treinamento?','A percepção subjetiva de esforço (PSE) é multiplicada pelos minutos efetivamente realizados. A média do grupo usa somente respostas recebidas. O formulário por link exige conexão e não estima automaticamente risco de lesão.'],
 ['O relatório inventa estatísticas?','Não. Os números vêm dos lances confirmados, com regras de contagem explícitas. Registros anulados ou em revisão ficam de fora, e a comissão confere a cobertura antes de divulgar.'],
 ['Posso trabalhar com várias categorias?','Sim. O clube define as categorias utilizadas e os acessos de sua comissão. Você organiza elenco, compromissos, scout, carga e histórico por categoria.'],
]
function Brand({footer=false}:{footer?:boolean}){
 return <a className={'site-logo'+(footer?' footer-logo':'')} href="#inicio" aria-label="ScoutHouse · Início"><span className="site-mark">S</span><span>SCOUT<span className="brand-house">HOUSE</span></span></a>
}
export function SalesPage(){
 useEffect(()=>{const previous=document.title;document.title='ScoutHouse — Scout ao vivo, controle de carga e relatório pós-jogo';return()=>{document.title=previous}},[])
 return <div className="site">
  <a className="site-skip" href="#inicio">Pular para o conteúdo</a>
  <header className="site-header">
   <Brand/>
   <nav aria-label="Seções da página">{NAV.map(([href,label])=><a key={href} href={href}>{label}</a>)}</nav>
   <div className="site-header-right"><a className="site-login" href={APP}>Entrar</a><a className="btn btn-accent small" href={SIGNUP}>Criar conta <ArrowUpRight size={15}/></a></div>
  </header>
  <main id="inicio">
   <section className="hero" aria-label="ScoutHouse para comissões técnicas">
    <div className="hero-text"><p className="site-eyebrow"><span className="accent-square"/> PARA COMISSÕES TÉCNICAS · FUTEBOL</p>
     <h1><span>O jogo</span><span>termina.</span><span>O dado fica<i>.</i></span></h1>
     <p className="hero-sub">Scout ao vivo, controle da carga de treino e relatório pós-jogo. Da base ao profissional, reúna os registros da comissão em um só lugar.</p>
     <div className="hero-actions"><a className="btn btn-accent" href="#scout-demo">Testar scout ao vivo <ArrowDown size={17}/></a><a className="hero-link" href={SIGNUP}>Criar minha conta <ArrowUpRight size={16}/></a></div>
     <p className="hero-micro"><Smartphone size={16}/> Acesse pelo navegador. Explore as demonstrações sem cadastro.</p>
    </div>
    <div className="hero-visual"><ScoutDemo/></div>
   </section>
   <nav className="capability-bar" aria-label="Explore os recursos"><a href="#scout-demo"><span>01 / CAMPO</span><strong>Scout ao vivo <ArrowUpRight size={14}/></strong></a><a href="#demo"><span>02 / SEMANA</span><strong>Controle de carga <ArrowUpRight size={14}/></strong></a><a href="#relatorio"><span>03 / PÓS-JOGO</span><strong>Relatório automatizado <ArrowUpRight size={14}/></strong></a></nav>
   <section className="site-section pain" id="sobre">
    <div className="section-heading"><div><p className="site-eyebrow"><span className="accent-square"/> O PROBLEMA DA COMISSÃO</p><h2>O apito final não deveria ser o início de outra jornada de trabalho.</h2></div><p>Se o scout, as respostas dos atletas e o relatório estão separados, a análise depende de juntar tudo depois. O ScoutHouse organiza o trabalho desde o primeiro registro.</p></div>
    <div className="pain-list"><div className="pain-labels"><span>ROTINA FRAGMENTADA</span><span>COM SCOUTHOUSE</span></div>
     {PAIN.map(({index,problem,answer,icon:Icon})=><article className="pain-row" key={index}><div><b>{index}</b><h3>{problem}</h3></div><ArrowRight className="pain-arrow" size={24}/><div><Icon size={21}/><p>{answer}</p></div></article>)}
    </div>
   </section>
   <section className="site-section product-section" id="recursos">
    <div className="section-heading"><div><p className="site-eyebrow"><span className="accent-square"/> POR DENTRO DO SCOUTHOUSE</p><h2>Preparação. Campo. Análise.</h2></div><p>Uma rotina por categoria, com o elenco, o calendário e os registros que a comissão realmente coletou.</p></div>
    <article className="product-feature feature-planning">
     <div className="product-copy"><span className="product-index">01 / ANTES DO JOGO</span><h3>Abra a semana sabendo o que vem a seguir.</h3><p>O centro de operações mostra os compromissos, os atletas e o último evento com scout. Planeje o microciclo e acesse carga e avaliações no mesmo espaço.</p><ul><li><CalendarDays size={17}/> Calendário MD por categoria</li><li><ClipboardCheck size={17}/> Elenco, avaliações e histórico</li><li><Activity size={17}/> PSE e controle de carga</li></ul></div>
     <figure className="product-figure"><div className="product-image-wrap"><img src="/produto/centro-operacoes.webp" alt="Tela real do ScoutHouse com próximo jogo, microciclo da categoria e contexto do elenco" width={1280} height={1195} loading="lazy" decoding="async"/></div><figcaption>Centro de operações · captura do ambiente de teste, dados fictícios.</figcaption></figure>
    </article>
    <div className="product-pair">
     <article className="product-feature feature-live" id="celular"><div className="product-copy"><span className="product-index">02 / DURANTE O JOGO</span><h3>Escolha a camisa. Registre o lance.</h3><p>Registre ações, escale atletas, distribua setores entre observadores e corrija um lançamento quando necessário.</p><a href="#scout-demo" className="section-link">Experimentar o scout <ArrowUpRight size={17}/></a></div><figure className="product-figure product-phone"><div className="product-image-wrap"><img src="/produto/scout-ao-vivo.webp" alt="ScoutHouse no celular: placar, cronômetro, camisas e botões de ação na interface de registro rápido" width={390} height={844} loading="lazy" decoding="async"/></div><figcaption>Registro rápido em celular simulado · dados fictícios.</figcaption></figure></article>
     <article className="product-feature feature-report" id="relatorio"><div className="product-copy"><span className="product-index">03 / DEPOIS DO JOGO</span><h3>Entregue números que podem ser conferidos.</h3><p>Após o encerramento confirmado, consulte estatísticas coletivas e individuais, minutagem, destaques e pontos de atenção com critérios explícitos. Salve em PDF ou exporte CSV.</p><ul><li><Check size={17}/> Gol contado uma vez na finalização</li><li><Check size={17}/> Lances anulados ou em revisão não entram no total</li></ul></div><figure className="product-figure report-figure"><div className="product-image-wrap"><img src="/produto/relatorio-pos-jogo.webp" alt="Página real de relatório pós-jogo em PDF gerado pelo ScoutHouse, mostrando placar, números coletivos e indicação de revisão" width={1200} height={849} loading="lazy" decoding="async"/></div><figcaption>PDF gerado em ensaio fictício, com aviso de revisão testado propositalmente.</figcaption></figure></article>
    </div>
   </section>
   <LoadDemo/>
   <section className="site-section workflow" id="como-funciona">
    <div className="section-heading"><div><p className="site-eyebrow"><span className="accent-square"/> COMECE POR UMA CATEGORIA</p><h2>Da primeira sessão à entrega.</h2></div><p>Você não precisa substituir toda a rotina de uma vez. Comece pelo elenco e pelo calendário da equipe que acompanha.</p></div>
    <div className="workflow-steps">{[
     ['01','Organize','Crie o clube, escolha a categoria e cadastre a relação de atletas.'],
     ['02','Registre','Convide a comissão, abra a partida e distribua os setores. No treino, abra a coleta de PSE.'],
     ['03','Confira','Sincronize os registros, confira as pendências e gere a análise do jogo ou da sessão.'],
    ].map(([index,title,copy])=><article key={index}><span>{index}</span><h3>{title}</h3><p>{copy}</p></article>)}</div>
    <div className="trust-row"><article><WifiOff size={23}/><div><h3>Preparado para conexão instável</h3><p>Entre e prepare a partida antes do jogo. A fila local ajuda a preservar ações, mas o aparelho precisa de armazenamento disponível e os observadores devem sincronizar antes de fechar. A coleta PSE por link requer internet.</p></div></article><article><LockKeyhole size={23}/><div><h3>Controle de acesso por clube e categoria</h3><p>A comissão trabalha com permissões de acesso; cada atleta responde ao próprio formulário. Os números apoiam a análise profissional, não substituem a revisão da comissão.</p></div></article></div>
   </section>
   <section className="site-section faq-section" id="faq"><div><p className="site-eyebrow"><span className="accent-square"/> PERGUNTAS FREQUENTES</p><h2>Antes de entrar em campo.</h2></div><div className="faq-list">{FAQ.map(([q,a])=><details key={q}><summary>{q}<span aria-hidden="true">+</span></summary><p>{a}</p></details>)}</div></section>
   <section className="site-section signup" id="comecar"><div><p className="site-eyebrow">SCOUTHOUSE · SUA COMISSÃO</p><h2>Comece pela próxima partida.</h2><p>Crie a conta e organize a primeira categoria. Ou explore a demonstração com dados fictícios antes de decidir.</p></div><div className="signup-actions"><a className="btn btn-dark" href={SIGNUP}>Criar conta <ArrowUpRight size={17}/></a><a className="btn btn-outline" href="#demo">Testar demonstração</a><a className="signup-login" href={APP}>Já tenho conta</a></div></section>
  </main>
  <footer className="footer"><div><Brand footer/><p>Scout ao vivo, controle de carga e análise de desempenho.</p></div><div className="footer-links"><a href={APP}>Entrar</a><a href={SIGNUP}>Criar conta</a><a href="/?pagina=termos">Termos de Uso</a><a href="/?pagina=privacidade">Política de Privacidade</a></div><p className="copyright">© {new Date().getFullYear()} ScoutHouse. Todos os direitos reservados.</p></footer>
 </div>
}
