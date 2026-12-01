/**
 * Termos de Uso e Política de Privacidade do ScoutHouse.
 *
 * RASCUNHO: texto provisório, escrito sem revisão jurídica. Não publicar para clientes antes de um advogado revisar
 * (ver tasks/plan.md, D2 e D3). Trechos entre colchetes ([a definir]) ainda precisam de dado real.
 *
 * Regra de versão: qualquer mudança de conteúdo sobe LEGAL_VERSION. Quem aceitou uma versão anterior
 * volta a ver a tela de aceite antes de usar o app. A versão aceita fica gravada em `aceite_usuario`.
 */
export const LEGAL_VERSION = 1
export const LEGAL_IS_DRAFT = true

export type LegalKind = 'termos' | 'privacidade'
export type LegalSection = { title: string; paragraphs: string[] }
export type LegalDoc = { title: string; summary: string; sections: LegalSection[] }

export function isLegalKind(value: unknown): value is LegalKind {
  return value === 'termos' || value === 'privacidade'
}

export const LEGAL_DOCS: Record<LegalKind, LegalDoc> = {
  termos: {
    title: 'Termos de Uso',
    summary: 'Regras para usar o ScoutHouse: quem pode entrar, o que pode ser registrado e o que acontece quando o contrato termina.',
    sections: [
      {
        title: '1. O que é o ScoutHouse',
        paragraphs: [
          'O ScoutHouse é um serviço por assinatura para registrar e acompanhar o desempenho de atletas de base: avaliações, histórico, scout de jogo e relatórios para as famílias.',
          'O serviço é prestado ao clube que contrata o acesso. A pessoa que cria a conta usa o serviço em nome desse clube.',
        ],
      },
      {
        title: '2. Conta e acesso',
        paragraphs: [
          'Para criar a conta é preciso informar nome, e-mail e senha. A senha é pessoal: não compartilhe e avise o clube se suspeitar de uso indevido.',
          'Cada pessoa vê somente os dados do clube e das categorias liberadas para o seu papel (administrador, treinador, analista ou só leitura).',
        ],
      },
      {
        title: '3. O que pode ser registrado',
        paragraphs: [
          'Os dados de atletas devem ser usados apenas para fins esportivos e de formação, dentro do clube que contratou o serviço.',
          'Você declara ter autorização do clube para registrar esses dados e se compromete a não compartilhá-los fora do ScoutHouse sem uma base legal.',
        ],
      },
      {
        title: '4. Atletas menores de idade',
        paragraphs: [
          'Para atletas menores de 18 anos, o tratamento dos dados depende de consentimento do responsável, que deve ser registrado no sistema, por finalidade.',
          'Aceitar estes Termos ao criar a conta não substitui o consentimento do responsável pelo atleta.',
        ],
      },
      {
        title: '5. Relatórios para as famílias',
        paragraphs: [
          'Os relatórios são entregues por link, com validade de 30 dias, e podem ser revogados a qualquer momento. Quem recebe o link não precisa de conta.',
          'Antes de enviar, confira o conteúdo: o relatório mostra só os dados do atleta indicado.',
        ],
      },
      {
        title: '6. Propriedade',
        paragraphs: [
          'O software, a marca e a metodologia do ScoutHouse pertencem ao ScoutHouse. O clube contrata o direito de acesso enquanto o contrato estiver ativo; isso não transfere a propriedade do sistema.',
          'Os dados dos atletas registrados pelo clube continuam sendo tratados conforme a Lei Geral de Proteção de Dados (LGPD) e a Política de Privacidade.',
        ],
      },
      {
        title: '7. Contrato, pagamento e fim da vigência',
        paragraphs: [
          'O acesso depende de contrato ativo. O pagamento pode ser feito pelo clube, pela liga acadêmica parceira ou por ambos, conforme o contrato.',
          'Quando o contrato termina, a conta passa para o modo só leitura, com exportação dos dados. Nenhum dado é apagado por causa do fim da vigência.',
        ],
      },
      {
        title: '8. Disponibilidade',
        paragraphs: [
          'Trabalhamos para manter o serviço no ar, mas ele pode ficar indisponível por manutenção ou por falha de terceiros. O app guarda no aparelho o que foi registrado sem internet e envia depois.',
          '[a definir com o advogado: limites de responsabilidade e nível de serviço]',
        ],
      },
      {
        title: '9. Mudanças nestes Termos',
        paragraphs: [
          'Quando estes Termos mudarem, publicaremos uma nova versão e pediremos um novo aceite antes de você continuar usando o app.',
        ],
      },
      {
        title: '10. Contato',
        paragraphs: ['Dúvidas sobre estes Termos: [e-mail de contato — a definir].'],
      },
    ],
  },
  privacidade: {
    title: 'Política de Privacidade',
    summary: 'Quais dados o ScoutHouse guarda, para quê, com quem são compartilhados e como você exerce seus direitos.',
    sections: [
      {
        title: '1. Quem é responsável pelos dados',
        paragraphs: [
          'A definição de quem é o controlador (quem decide sobre os dados) e quem é o operador (quem os trata por conta de outro) entre o clube e o ScoutHouse será registrada no contrato do clube: [a definir com o advogado].',
        ],
      },
      {
        title: '2. Quais dados tratamos',
        paragraphs: [
          'Dados da conta: nome, e-mail e ações feitas no sistema (por exemplo, quem registrou um lance).',
          'Dados de atletas, registrados pelo clube: nome, número da camisa, posição, data de nascimento, altura, peso, pé dominante, avaliações, estatísticas de jogo e treino.',
          'Dados de responsáveis, quando o clube os registra: nome, e-mail, telefone e o consentimento dado.',
        ],
      },
      {
        title: '3. Para que usamos',
        paragraphs: [
          'Para prestar o serviço contratado: registrar o desempenho, gerar histórico e relatórios, e manter a conta segura.',
          'Não vendemos dados e não os usamos para publicidade. As bases legais de cada finalidade serão confirmadas na revisão jurídica: [a definir].',
        ],
      },
      {
        title: '4. Com quem compartilhamos',
        paragraphs: [
          'Usamos provedores de infraestrutura (hospedagem do app e banco de dados) que tratam os dados apenas para operar o serviço.',
          'Os relatórios só chegam às famílias quando o clube envia o link. Não há outro compartilhamento sem base legal.',
        ],
      },
      {
        title: '5. Atletas menores de idade',
        paragraphs: [
          'Dados de menores só devem ser registrados com o consentimento do responsável, separado por finalidade (desempenho interno, relatório para a família, imagem, entre outras). Cada consentimento pode ser revogado sem afetar os demais.',
          'O consentimento dado pelo responsável vale até o atleta completar 18 anos. Depois disso, o próprio atleta passa a decidir.',
        ],
      },
      {
        title: '6. Por quanto tempo guardamos',
        paragraphs: [
          'Por padrão, os dados de um atleta são mantidos por 2 anos após a saída dele do clube. Depois disso, o nome e os dados que identificam a pessoa são anonimizados, e os totais da equipe são preservados.',
          '[prazo final — a confirmar com o advogado]',
        ],
      },
      {
        title: '7. Seus direitos',
        paragraphs: [
          'Você pode pedir confirmação de que tratamos seus dados, acesso, correção, anonimização ou eliminação, portabilidade e informação sobre compartilhamento, e pode revogar um consentimento a qualquer momento.',
          'Os pedidos sobre dados de atletas devem ser feitos pelo clube ou pelo responsável ao contato abaixo.',
        ],
      },
      {
        title: '8. Segurança',
        paragraphs: [
          'O acesso é restrito por clube e por papel, com login individual. Cada clube só enxerga os próprios dados.',
        ],
      },
      {
        title: '9. Contato e encarregado de dados',
        paragraphs: ['Encarregado de dados (DPO): [nome e e-mail — a definir].'],
      },
    ],
  },
}
