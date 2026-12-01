import { useEffect } from 'react'
import { Activity, BarChart3, CalendarDays, ClipboardCheck, RefreshCw, Smartphone, Swords, Target, Users, WifiOff } from 'lucide-react'
import './site.css'

/** Para onde vão os botões "Entrar" e "Criar conta": o sistema de verdade. */
const APP = '/app'
const SIGNUP = '/app?cadastro=1'

const NAV: Array<[string, string]> = [['#inicio', 'Início'], ['#sobre', 'Sobre'], ['#recursos', 'Recursos'], ['#como-funciona', 'Como funciona'], ['#comecar', 'Começar']]

/** Mini painel de scout, só ilustração (os números são de exemplo). */
function ScoutMock() {
  const rows: Array<[string, number]> = [['Passes certos', 18], ['Passes errados', 3], ['Desarmes', 5], ['Finalizações', 4]]
  return (
    <div className="mock mock-scout" role="img" aria-label="Exemplo do painel de scout com contadores por atleta">
      <div className="mock-head"><span className="mock-dot" /> Exemplo · registrando</div>
      <strong className="mock-name">Atleta 10</strong>
      <div className="mock-grid">
        {rows.map(([label, value]) => <div className="mock-metric" key={label}><span>{label}</span><b>{value}</b><i>+1</i></div>)}
      </div>
    </div>
  )
}

function CalendarMock() {
  const days: Array<[string, string]> = [['Ter', 'MD-4'], ['Qua', 'MD-3'], ['Qui', 'MD-2'], ['Sex', 'MD-1'], ['Sáb', 'MD']]
  return (
    <div className="mock mock-calendar" role="img" aria-label="Exemplo do calendário de periodização com MD, MD-1, MD-2">
      <div className="mock-head">Calendário MD · exemplo</div>
      <div className="mock-days">
        {days.map(([d, tag]) => <div className={`mock-day ${tag === 'MD' ? 'match' : ''}`} key={d}><small>{d}</small><b>{tag}</b></div>)}
      </div>
      <div className="mock-line"><Swords size={15} /> Jogo ao vivo</div>
      <div className="mock-line"><Target size={15} /> Treino de finalização</div>
    </div>
  )
}

function ChartMock() {
  const bars = [32, 44, 40, 58, 66, 74]
  return (
    <div className="mock mock-chart" role="img" aria-label="Exemplo de gráfico de evolução de um atleta">
      <div className="mock-head">Evolução · exemplo</div>
      <div className="mock-bars">{bars.map((h, i) => <span key={i} style={{ height: `${h}%` }} />)}</div>
    </div>
  )
}

function SyncMock() {
  return (
    <div className="mock mock-sync" role="img" aria-label="Exemplo do registro sem sinal sincronizando depois">
      <div className="mock-line"><WifiOff size={16} /> Sem sinal: tudo salvo no aparelho</div>
      <div className="mock-arrow" aria-hidden="true">↓</div>
      <div className="mock-line ok"><RefreshCw size={16} /> Voltou o sinal: sincronizado com o clube</div>
    </div>
  )
}

const FEATURES: Array<{ icon: typeof Swords; name: string; sub: string; text: string }> = [
  { icon: Swords, name: 'Jogo ao vivo', sub: 'Vários observadores no mesmo jogo', text: 'Cada observador cobre um setor. Escalação, lances e substituições em tempo real.' },
  { icon: Target, name: 'Scout de treino', sub: 'Finalização e ações por atleta', text: 'Contadores rápidos, com perna dominante e não dominante.' },
  { icon: ClipboardCheck, name: 'Avaliações', sub: 'Notas por critério e histórico', text: 'Avaliações periódicas, evolução e a ficha completa de cada atleta.' },
]

const TILES: Array<[typeof Users, string]> = [[Users, 'Elenco'], [CalendarDays, 'Calendário MD'], [ClipboardCheck, 'Avaliações'], [Activity, 'Jogo ao vivo']]

/** Página de venda do ScoutHouse. Estrutura do design.md (Base Fit Studio), conteúdo do produto. */
export function SalesPage() {
  useEffect(() => {
    const previous = document.title
    document.title = 'ScoutHouse — Scout e avaliação de atletas de base'
    return () => { document.title = previous }
  }, [])

  return (
    <div className="site">
      <header className="site-header">
        <a className="site-logo" href="#inicio" aria-label="ScoutHouse"><span className="site-mark">S</span><span>SCOUTHOUSE</span></a>
        <nav aria-label="Seções da página">
          {NAV.map(([href, label], i) => <a key={href} href={href} className={i === 0 ? 'active' : ''}>{label}</a>)}
        </nav>
        <div className="site-header-right">
          <a className="site-login" href={APP}>Já tem conta?</a>
          <a className="btn btn-accent small" href={SIGNUP}>Criar conta</a>
        </div>
      </header>

      <section className="hero" id="inicio">
        <div className="hero-art" aria-hidden="true" />
        <div className="hero-text">
          <p className="kicker">ScoutHouse · Scout e avaliação de atletas de base</p>
          <h1>Onde cada lance vira evolução</h1>
          <p className="hero-sub">Registre jogos e treinos ao vivo, avalie seus atletas e acompanhe a evolução de cada um, direto do celular.</p>
          <div className="hero-actions">
            <a className="btn btn-accent" href={SIGNUP}>Criar conta</a>
            <a className="hero-link" href={APP}>Já tem conta? Entrar</a>
          </div>
        </div>
      </section>

      <section className="about grey" id="sobre">
        <div className="about-visual"><ScoutMock /></div>
        <div className="card paper">
          <h2>Sobre o ScoutHouse</h2>
          <p>O ScoutHouse é o sistema da comissão técnica da base. Em vez de papel, planilha e mensagens soltas, você registra cada jogo e cada treino em um só lugar e guarda o histórico de cada atleta.</p>
          <p>Nasceu na rotina de um clube de base: vários observadores no mesmo jogo, registro rápido com o dedo e dados que continuam salvos mesmo sem sinal.</p>
          <a className="btn btn-accent" href="#recursos">Ver recursos</a>
        </div>
      </section>

      <section className="classes dark" id="recursos">
        <h2 className="light">Nossos recursos</h2>
        <div className="class-strip paper">
          {FEATURES.map(({ icon: Icon, name, sub, text }) => (
            <article key={name}>
              <div className="class-art"><Icon size={64} strokeWidth={1.5} /></div>
              <h3>{name}</h3>
              <p className="sub">{sub}</p>
              <p className="price">{text}</p>
              <a className="btn btn-purple" href={SIGNUP}>Experimentar</a>
            </article>
          ))}
        </div>
      </section>

      <section className="benefits grey" id="como-funciona">
        <div className="headline-card"><h2>Transforme o que você vê no campo em decisão</h2></div>
        <div className="row">
          <div className="row-visual"><CalendarMock /></div>
          <div className="row-text">
            <h3>Registro</h3>
            <p>Planeje a semana pelo calendário MD e abra o scout dentro de cada evento. Jogo, treino e números ficam no mesmo lugar, na categoria certa.</p>
          </div>
        </div>
        <div className="row reverse">
          <div className="row-text on-dark">
            <h3>Evolução</h3>
            <p>Histórico completo de cada atleta: avaliações por critério, gráficos de evolução e comparação entre períodos.</p>
          </div>
          <div className="row-visual"><ChartMock /></div>
        </div>
        <div className="row">
          <div className="row-visual"><SyncMock /></div>
          <div className="row-text">
            <h3>Decisão</h3>
            <p>O que foi registrado fica salvo no aparelho, sincroniza quando o sinal volta e vai para o histórico do clube na nuvem, com acesso só da sua comissão.</p>
          </div>
        </div>
      </section>

      <section className="app-band dark" id="celular">
        <div className="app-card">
          <h2>Funciona no celular!</h2>
          <p>Abra o ScoutHouse no navegador do celular, sem instalar nada. O registro continua mesmo sem sinal.</p>
          <a className="btn btn-dark" href={APP}><Smartphone size={16} /> Entrar no sistema</a>
        </div>
      </section>

      <section className="signup grey" id="comecar">
        <div className="card paper">
          <h2>Vamos começar</h2>
          <p>Crie sua conta e monte o clube em poucos minutos.</p>
        </div>
        <div className="steps">
          <ol>
            <li><b>1</b><span>Crie sua conta com e-mail e senha.</span></li>
            <li><b>2</b><span>Cadastre o clube e escolha as categorias.</span></li>
            <li><b>3</b><span>Convide a comissão técnica e comece o scout.</span></li>
          </ol>
          <a className="btn btn-accent wide" href={SIGNUP}>Criar conta</a>
          <a className="btn btn-outline wide" href={APP}>Já tem conta? Entrar</a>
        </div>
      </section>

      <section className="gallery dark" aria-label="O que tem dentro do sistema">
        {TILES.map(([Icon, label], i) => (
          <div className={`tile tile-${i}`} key={label}><Icon size={44} strokeWidth={1.5} /><span>{label}</span></div>
        ))}
      </section>

      <footer className="footer dark">
        <div className="footer-mark" aria-hidden="true">S</div>
        <div className="cols">
          <div><h4>Sistema</h4><p><a href={APP}>Entrar</a><br /><a href={SIGNUP}>Criar conta</a></p></div>
          <div><h4>Explorar</h4><p>{NAV.map(([href, label]) => <span key={href}><a href={href}>{label}</a><br /></span>)}</p></div>
          <div><h4>Legal</h4><p><a href="/?pagina=termos">Termos de Uso</a><br /><a href="/?pagina=privacidade">Política de Privacidade</a></p></div>
        </div>
        <a className="btn paper-btn" href={APP}>Entrar no sistema</a>
        <p className="legal"><span><BarChart3 size={13} /> ScoutHouse</span><span>© 2026 ScoutHouse. Todos os direitos reservados.</span></p>
      </footer>

      <a className="side-tab" href={APP}>Já tem conta? Entrar</a>
    </div>
  )
}
