import { ThemeToggle } from '../shared/ui/ThemeToggle'
import '../shared/ui/brand.css'

export function UpdateGate() {
  return <main className="update-gate" role="alertdialog" aria-labelledby="update-gate-title"><div className="update-gate-theme"><ThemeToggle /></div><h1 id="update-gate-title">Atualize o app para continuar</h1><p>Esta versão ficou antiga e pode gravar dados no formato errado. Seus registros que ainda não foram enviados continuam guardados neste aparelho.</p><button className="primary-button" type="button" onClick={() => window.location.reload()}>Atualizar agora</button></main>
}
