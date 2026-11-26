export const LEGAL_VERSION = '1.0';

export type LegalDocumentKey = 'terms' | 'privacy';

export const legalDocuments: Record<LegalDocumentKey, { title: string; updated: string; sections: { title: string; body: string }[] }> = {
  terms: {
    title: 'Termos de Uso',
    updated: 'Versão 1.0 · documento preliminar',
    sections: [
      {
        title: '1. Responsável e aceitação',
        body: 'O VSFIT Personal é operado por Laercio Santos. Contato: vsfitgym@gmail.com. O responsável informou que não possui CNPJ; o endereço oficial ainda está pendente e deve ser incluído antes da publicação. Ao criar uma conta ou aceitar um convite, você declara que leu e aceita estes Termos e a Política de Privacidade.',
      },
      {
        title: '2. O que o app oferece',
        body: 'O VSFIT Personal permite que profissionais organizem alunos e treinos, e que alunos consultem planos, registrem sessões, acompanhem indicadores e troquem mensagens com o personal vinculado. Recursos e disponibilidade podem mudar para manter e melhorar o serviço.',
      },
      {
        title: '3. Contas e menores de idade',
        body: 'Mantenha seus dados corretos e proteja suas credenciais. O uso por menores de 18 anos só é permitido com autorização prévia e acompanhamento de pai, mãe ou responsável legal. O personal que envia o convite declara que verificou a idade ou obteve e mantém essa autorização antes de cadastrar o aluno. O responsável pode solicitar informações ou exclusão pelo contato indicado nestes Termos.',
      },
      {
        title: '4. Saúde e prática de exercícios',
        body: 'O app é uma ferramenta de organização e acompanhamento de treinos; não presta atendimento médico, diagnóstico, fisioterapia nem serviço de emergência. O personal é responsável pela orientação profissional que fornece, e cada usuário deve respeitar seus limites e buscar orientação de profissional de saúde quando necessário. Interrompa o exercício e procure atendimento diante de dor ou mal-estar. Não use o app para comunicar emergências.',
      },
      {
        title: '5. Dados e comunicação entre personal e aluno',
        body: 'Ao se vincular por convite, o aluno permite que o personal responsável acesse os dados necessários ao acompanhamento, como treinos, registros de sessões e mensagens. O personal deve usar esses dados apenas para a relação de acompanhamento, manter sigilo e obter as autorizações necessárias, especialmente quando envolver menor de idade ou informação de saúde.',
      },
      {
        title: '6. Uso permitido e conteúdo',
        body: 'Não use o app para atividades ilegais, assédio, fraude, violação de direitos de terceiros ou tentativa de acesso não autorizado. Você responde pelo conteúdo que envia. Só compartilhe imagens, vídeos e informações que tenha direito de usar e que sejam necessários ao acompanhamento.',
      },
      {
        title: '7. Disponibilidade e cobranças',
        body: 'O serviço pode ficar temporariamente indisponível para manutenção ou por falhas de conexão e de fornecedores. No estado atual do app, a assinatura e a cobrança automatizada ainda não estão habilitadas; qualquer contratação futura terá condições apresentadas antes da cobrança e estes Termos serão atualizados.',
      },
      {
        title: '8. Encerramento e contato',
        body: 'Você pode deixar de usar o app e solicitar o encerramento da conta e a exclusão de dados pelo e-mail vsfitgym@gmail.com. Algumas informações poderão ser mantidas pelo prazo necessário para cumprir obrigações legais ou proteger direitos. Estes Termos seguem a legislação brasileira. Dúvidas: vsfitgym@gmail.com.',
      },
    ],
  },
  privacy: {
    title: 'Política de Privacidade',
    updated: 'Versão 1.0 · documento preliminar',
    sections: [
      {
        title: '1. Quem trata os dados',
        body: 'O responsável pelo VSFIT Personal é Laercio Santos, contato de privacidade: vsfitgym@gmail.com. O responsável informou que não possui CNPJ; o endereço oficial ainda está pendente e deve ser incluído antes da publicação. Esta política descreve o tratamento realizado pelo app no estado atual.',
      },
      {
        title: '2. Dados tratados',
        body: 'Podemos tratar nome, e-mail, dados de perfil do personal (incluindo CREF, se informado), vínculo por convite, objetivo e notas do aluno, treinos atribuídos, exercícios, cargas, repetições, duração e histórico de sessões, mensagens e preferências do app. Notas sobre lesões, limitações ou condições físicas podem revelar dados pessoais sensíveis de saúde; evite registrá-las salvo quando necessárias e com a autorização adequada.',
      },
      {
        title: '3. Para que usamos os dados',
        body: 'Usamos os dados para criar e proteger contas, vincular alunos ao personal correto, montar e exibir treinos, registrar evolução, viabilizar mensagens, manter preferências e atender solicitações. Dados de treino e saúde são usados para o acompanhamento solicitado pelo usuário e dependem de consentimento específico e destacado. A autenticação, o banco de dados e o armazenamento de arquivos do app utilizam Supabase.',
      },
      {
        title: '4. Compartilhamento',
        body: 'Os dados do aluno são disponibilizados ao personal ao qual ele foi vinculado, para fins de acompanhamento. Dados também podem ser processados por fornecedores técnicos necessários à operação (como Supabase) e compartilhados quando exigido por lei ou necessário para proteger direitos e a segurança do serviço. Não vendemos dados pessoais nem usamos publicidade comportamental no app atual.',
      },
      {
        title: '5. Armazenamento e retenção',
        body: 'Os dados ficam armazenados no projeto Supabase configurado para o app, cuja região foi informada pelo responsável como Brasil. O responsável deve confirmar essa configuração e verificar a localização e as transferências realizadas por suboperadores do fornecedor antes do lançamento. Mantemos os dados enquanto a conta e a relação de acompanhamento estiverem ativas ou pelo prazo necessário para obrigações legais. A exclusão pode ser solicitada pelo e-mail de privacidade.',
      },
      {
        title: '6. Menores e dados de saúde',
        body: 'O uso por menores de 18 anos requer autorização prévia do pai, mãe ou responsável legal. O personal que envia o convite declara que obteve e mantém essa autorização. O responsável pode exercer os direitos do menor pelo contato abaixo. Informações de saúde são tratadas apenas quando necessárias ao acompanhamento e mediante consentimento específico; esse consentimento pode ser retirado, ciente de que isso pode limitar recursos de acompanhamento.',
      },
      {
        title: '7. Seus direitos',
        body: 'Nos termos da LGPD, você pode solicitar confirmação e acesso, correção, anonimização, bloqueio ou eliminação de dados, informações sobre compartilhamento, portabilidade quando aplicável e revisão de decisões automatizadas. Também pode revogar consentimentos. Envie a solicitação para vsfitgym@gmail.com; poderemos confirmar sua identidade para proteger a conta.',
      },
      {
        title: '8. Segurança e contato',
        body: 'Adotamos controles técnicos disponíveis na plataforma para restringir o acesso por conta e vínculo, mas nenhum serviço conectado à internet oferece segurança absoluta. Em caso de dúvida, solicitação ou incidente relacionado a dados, escreva para vsfitgym@gmail.com. Esta versão deve ser revisada e atualizada quando mudarem os recursos ou fornecedores.',
      },
    ],
  },
};
