import { useEffect } from 'react'
import { Activity, BarChart3, CalendarDays, CheckCircle2, ClipboardCheck, FileText, Link2, LockKeyhole, Smartphone, Swords, Target, Users, WifiOff } from 'lucide-react'
import './site.css'

const APP='/app'
const SIGNUP='/app?cadastro=1'
const NAV=[['#inicio','Início'],['#recursos','Recursos'],['#carga','Controle de carga'],['#como-funciona','Como funciona'],['#comecar','Começar']]
const DAYS=['Seg','Ter','Qua','Qui','Sex','Sáb','Dom']
const BARS=[80,480,535,400,240,80,720]
const FEATURES=[
  {icon:Swords,title:'Scout de jogo ao vivo',text:'Registre lances, escalações e substituições. Distribua os setores entre observadores da mesma comissão.'},
  {icon:CalendarDays,title:'Calendário MD',text:'Organize jogos e treinos por categoria. Acompanhe a periodização dos compromissos até o dia da partida.'},
  {icon:Activity,title:'Controle de carga',text:'Colete a percepção de esforço e minutos individuais. Visualize a carga por atleta e a média do grupo.'},
  {icon:Target,title:'Scout de treinamento',text:'Registre finalizações com a perna dominante e não dominante e acompanhe indicadores técnicos.'},
  {icon:ClipboardCheck,title:'Avaliações de atletas',text:'Guarde avaliações periódicas, critérios e histórico de desenvolvimento de cada atleta.'},
  {icon:FileText,title:'Desempenho e relatórios',text:'Reúna os registros do campo em indicadores, comparações entre períodos e relatórios para a comissão.'},
]
function LoadChart({compact=false}:{compact?:boolean}){
  return <div className={'sales-chart '+(compact?'compact':'')} aria-label="Exemplo fictício de carga média diária em unidades arbitrárias">
    <div className="chart-heading"><div><span>SEMANA DE TREINAMENTO</span><strong>Carga média do grupo</strong></div><span className="chart-unit">UA</span></div>
    <div className="chart-grid">{BARS.map((v,i)=><div className="chart-day" key={DAYS[i]}><b>{v}</b><div className="chart-track"><span className={i===6?'match':''} style={{height:`${v/800*100}%`}}/></div><small>{DAYS[i]}</small></div>)}</div>
    <div className="chart-footer"><span><i/> Treino</span><span><i className="game"/> Jogo</span><span>Dados ilustrativos</span></div>
  </div>
}
function HeroDashboard(){
  return <div className="hero-dashboard" aria-label="Prévia ilustrativa ScoutHouse Load">
    <div className="dash-top"><div><span className="dash-mark">S</span><b>SCOUTHOUSE</b></div><span className="dash-badge">SUB-17 · MD-4</span></div>
    <div className="dash-grid"><div className="dash-stat"><span>Carga média</span><b>535 <small>UA</small></b></div><div className="dash-stat"><span>Cobertura</span><b>75<small>%</small></b><span>6 de 8 respostas</span></div></div>
    <LoadChart compact/>
    <div className="dash-table"><div><span>ATLETA</span><span>PSE</span><span>MIN</span><span>UA</span></div>{[['Atleta A','7','90','630'],['Atleta B','6','80','480'],['Atleta C','8','90','720']].map(row=><div key={row[0]}>{row.map((v,i)=><span key={i}>{v}</span>)}</div>)}</div>
    <div className="dash-caption"><CheckCircle2 size={14}/> Exemplo fictício · controle de carga</div>
  </div>
}
function FormMock(){
  return <div className="form-mock" aria-label="Ilustração de formulário individual de esforço">
    <div className="form-top"><span className="dash-mark">S</span><strong>SCOUTHOUSE LOAD</strong></div>
    <small>ATLETA A · TREINO MD-4</small>
    <h3>Como foi sua sessão?</h3><p>Considerando a sessão inteira, quanto esforço você sentiu?</p>
    <div className="form-scale">{Array.from({length:11},(_,i)=><span key={i} className={i===7?'chosen':''}>{i}</span>)}</div>
    <div className="scale-label"><span>Nenhum esforço</span><span>Máximo</span></div>
    <div className="form-duration"><span>Minutos realizados</span><b>90 min</b></div>
    <div className="form-submit">Enviar resposta <CheckCircle2 size={15}/></div>
    <small>Ilustração · sem dados reais</small>
  </div>
}
export function SalesPage(){
  useEffect(()=>{
    const previous=document.title
    document.title='ScoutHouse — Scout, controle de carga e desempenho'
    return()=>{document.title=previous}
  },[])
  return <div className="site">
    <header className="site-header">
      <a className="site-logo" href="#inicio" aria-label="ScoutHouse"><span className="site-mark">S</span><span>SCOUTHOUSE</span></a>
      <nav aria-label="Seções da página">{NAV.map(([href,label])=><a key={href} href={href}>{label}</a>)}</nav>
      <div className="site-header-right"><a className="site-login" href={APP}>Entrar</a><a className="btn btn-accent small" href={SIGNUP}>Criar conta</a></div>
    </header>
    <main id="inicio">
      <section className="hero">
        <div className="hero-art" aria-hidden="true"/>
        <div className="hero-text"><p className="kicker">SCOUT · TREINAMENTO · PERFORMANCE</p>
          <h1>Do treino ao jogo.<br/><span>Dados que evoluem.</span></h1>
          <p className="hero-sub">Uma plataforma para comissões técnicas de futebol de base. Registre o que acontece em campo, acompanhe a carga de treino e entenda a evolução de cada atleta.</p>
          <div className="hero-actions"><a className="btn btn-accent" href={SIGNUP}>Criar minha conta</a><a className="hero-link" href="#carga">Conhecer ScoutHouse Load</a></div>
          <div className="hero-tags"><span><Smartphone size={15}/> No celular</span><span><Users size={15}/> Por categoria</span><span><LockKeyhole size={15}/> Controle de acesso</span></div>
        </div>
        <div className="hero-visual"><HeroDashboard/></div>
      </section>
      <section className="site-wrap resource-section" id="recursos">
        <div className="section-intro"><div><p className="kicker dark-kicker">O HUB DA COMISSÃO TÉCNICA</p><h2>Tudo o que acontece<br/>no campo, em um lugar.</h2></div><p>Do registro rápido à leitura do desempenho. Organize a rotina por clube, categoria e compromisso, sem depender de planilhas soltas.</p></div>
        <div className="resource-grid">{FEATURES.map(({icon:Icon,title,text})=><article key={title} className={title==='Controle de carga'?'featured':''}><span className="feature-icon"><Icon size={24} strokeWidth={1.8}/></span><h3>{title}</h3><p>{text}</p>{title==='Controle de carga'&&<a href="#carga">Ver como funciona</a>}</article>)}</div>
      </section>
      <section className="load-showcase site-wrap" id="carga">
        <div className="load-copy"><p className="kicker">SCOUTHOUSE LOAD</p><h2>Conheça a carga.<br/><span>Entenda o microciclo.</span></h2><p>O atleta responde à percepção subjetiva de esforço (PSE) e informa os minutos efetivamente realizados. O ScoutHouse calcula a carga da sessão e organiza as informações para a comissão.</p>
          <div className="formula"><b>PSE × minutos</b><span> = </span><b>UA</b><small>Unidades arbitrárias de carga</small></div>
          <ul><li><Link2 size={18}/> Link individual de resposta</li><li><Activity size={18}/> Carga por atleta e média diária do grupo</li><li><BarChart3 size={18}/> Histórico semanal e cobertura das respostas</li></ul>
          <p className="load-disclaimer">Os dados apoiam a avaliação da comissão. Não substituem decisões profissionais nem estimam automaticamente risco de lesão.</p>
        </div>
        <div className="load-visual"><FormMock/><div className="load-chart-preview"><LoadChart/></div></div>
      </section>
      <section className="site-wrap workflow" id="como-funciona">
        <div className="section-intro"><div><p className="kicker dark-kicker">COMO FUNCIONA</p><h2>Uma rotina conectada.</h2></div><p>O mesmo histórico acompanha o atleta do início da semana até a análise da partida.</p></div>
        <div className="workflow-grid">
          <article><span className="step-number">01</span><CalendarDays size={28}/><h3>Planeje</h3><p>Organize a categoria e os compromissos no calendário MD.</p></article>
          <article><span className="step-number">02</span><Swords size={28}/><h3>Registre</h3><p>Faça o scout em campo e abra a coleta individual após a sessão.</p></article>
          <article><span className="step-number">03</span><BarChart3 size={28}/><h3>Analise</h3><p>Consulte carga observada, desempenho, pendências de resposta e evolução individual.</p></article>
        </div>
      </section>
      <section className="site-wrap reliability" id="sobre"><div><p className="kicker">FEITO PARA A ROTINA DE CAMPO</p><h2>A informação precisa acompanhar o jogo.</h2><p>O ScoutHouse foi pensado para a comissão por categoria. A experiência funciona no navegador do celular, sem instalar aplicativos.</p></div><div className="reliability-grid"><div><WifiOff size={25}/><h3>Scout sem sinal</h3><p>Os fluxos de scout compatíveis guardam registros no aparelho para sincronizar depois. A coleta de carga por link precisa de conexão.</p></div><div><LockKeyhole size={25}/><h3>Acesso por clube</h3><p>Permissões por categoria e registros de carga com histórico de correções. Cada atleta responde somente ao próprio formulário.</p></div></div></section>
      <section className="signup site-wrap" id="comecar"><div><p className="kicker">SCOUTHOUSE</p><h2>Prepare sua comissão para a próxima sessão.</h2><p>Crie a conta, cadastre o clube, escolha as categorias e convide sua equipe.</p></div><div className="signup-actions"><a className="btn btn-dark" href={SIGNUP}>Criar conta</a><a className="btn btn-outline" href={APP}>Já tenho conta</a></div></section>
    </main>
    <footer className="footer"><div><a className="site-logo" href="#inicio"><span className="site-mark">S</span><span>SCOUTHOUSE</span></a><p>Scout, treinamento e desempenho de atletas de base.</p></div><div className="footer-links"><a href={APP}>Entrar</a><a href={SIGNUP}>Criar conta</a><a href="/?pagina=termos">Termos de Uso</a><a href="/?pagina=privacidade">Política de Privacidade</a></div><p className="copyright">© 2026 ScoutHouse. Todos os direitos reservados.</p></footer>
  </div>
}
