/**
 * Documentos Corporativos Pré-Carregados para Demonstração Interativa no GitHub Pages.
 * Mantêm paridade exata com /sample_docs para testes instantâneos no navegador.
 */
window.NEXUS_SAMPLE_DOCS = [
  {
    id: "doc_contrato_saas_2026",
    filename: "Contrato_SaaS_Enterprise_2026.pdf",
    file_type: "pdf",
    size_bytes: 184320,
    uploaded_at: "2026-10-01T09:00:00Z",
    pages: [
      {
        page: 1,
        content: `CONTRATO DE LICENCIAMENTO DE SOFTWARE CORPORATIVO (SaaS ENTERPRISE)
Número do Contrato: NXS-2026-0418 | Vigência: 24 meses a partir de 01/03/2026
CONTRATADA: Nexus Cloud Tecnologia Ltda., CNPJ 42.198.765/0001-12, sede em Uberlândia/MG.
CONTRATANTE: Grupo Horizonte Logística S.A., CNPJ 18.432.901/0001-88, sede em São Paulo/SP.

CLÁUSULA 1 — OBJETO E ESCOPO
1.1. O presente instrumento tem por objeto o licenciamento da plataforma corporativa Nexus AI Suite, incluindo módulo de Automação Documental, API REST dedicada e painel de auditoria em tempo real para até 250 usuários ativos simultâneos.
1.2. A implantação inicial (onboarding, treinamento de gestores e integração via webhook) será concluída em até 15 dias úteis após a assinatura, sem custo adicional de setup.`
      },
      {
        page: 2,
        content: `CLÁUSULA 2 — VALORES, REAJUSTE E CONDIÇÕES DE PAGAMENTO
2.1. Pela licença Enterprise, a CONTRATANTE pagará a mensalidade fixa de R$ 18.500,00 (dezoito mil e quinhentos reais), com vencimento todo dia 10 de cada mês mediante boleto bancário ou PIX corporativo.
2.2. Os valores serão reajustados anualmente na data de aniversário do contrato com base na variação acumulada do IPCA (IBGE) nos últimos 12 meses. Em caso de índice negativo, aplica-se reajuste zero.
2.3. O atraso no pagamento superior a 10 dias corridos acarretará multa moratória de 2% (dois por cento) e juros de 1% (um por cento) ao mês pro rata die. A suspensão temporária do acesso somente ocorrerá após 30 dias de inadimplência e notificação formal prévia de 5 dias úteis.`
      },
      {
        page: 3,
        content: `CLÁUSULA 3 — ACORDO DE NÍVEL DE SERVIÇO (SLA) E SUPORTE
3.1. A CONTRATADA garante disponibilidade mínima (uptime) de 99,9% ao mês para os serviços críticos de produção, excluídas janelas de manutenção programada avisadas com 72 horas de antecedência.
3.2. Tempo máximo de primeira resposta (SLA de atendimento):
- Severidade Crítica (P1 — sistema indisponível): até 30 minutos, 24x7, com escalonamento direto à engenharia sênior.
- Severidade Alta (P2 — funcionalidade degradada): até 2 horas úteis.
- Severidade Normal (P3 — dúvidas operacionais): até 8 horas úteis.
3.3. Caso a disponibilidade mensal fique abaixo de 99,9%, a CONTRATANTE fará jus a crédito automático de 5% na fatura subsequente para cada 0,5% abaixo da meta, limitado a 30% do valor mensal.`
      },
      {
        page: 4,
        content: `CLÁUSULA 4 — RESCISÃO, MULTA E PORTABILIDADE DE DADOS
4.1. O contrato possui fidelidade mínima de 12 meses. A rescisão imotivada pela CONTRATANTE antes do término do período de fidelidade implicará multa rescisória equivalente a 20% (vinte por cento) do saldo das mensalidades vincendas até completar o 12º mês.
4.2. Após o 12º mês, qualquer das partes poderá rescindir sem ônus mediante aviso prévio por escrito com antecedência mínima de 60 (sessenta) dias corridos.
4.3. Em caso de encerramento contratual, a CONTRATADA disponibilizará exportação integral de todos os documentos, metadados e logs em formato JSON/PDF por até 45 dias após o término, realizando a eliminação segura (sanitização) após esse prazo mediante certificado de descarte.`
      },
      {
        page: 5,
        content: `CLÁUSULA 5 — PROTEÇÃO DE DADOS (LGPD) E FORO
5.1. As partes comprometem-se a cumprir integralmente a Lei Geral de Proteção de Dados (Lei nº 13.709/2018). A CONTRATADA atua como Operadora e a CONTRATANTE como Controladora dos dados pessoais processados.
5.2. Nenhum documento enviado pela CONTRATANTE será utilizado para treinamento de modelos públicos de Inteligência Artificial. Todos os dados são criptografados em trânsito (TLS 1.3) e em repouso (AES-256).
5.3. O Encarregado de Dados (DPO) da CONTRATADA pode ser acionado pelo canal dpo@nexuscloud.com.br, com prazo de resposta de até 24 horas para incidentes de segurança.
5.4. Fica eleito o Foro Central da Comarca de São Paulo/SP para dirimir quaisquer controvérsias oriundas deste contrato.`
      }
    ]
  },
  {
    id: "doc_politica_lgpd_2026",
    filename: "Politica_Seguranca_Informacao_LGPD.pdf",
    file_type: "pdf",
    size_bytes: 142800,
    uploaded_at: "2026-10-02T14:30:00Z",
    pages: [
      {
        page: 1,
        content: `POLÍTICA CORPORATIVA DE SEGURANÇA DA INFORMAÇÃO E CONFORMIDADE LGPD
Código: POL-SEC-2026-v3.2 | Aprovação: Comitê Executivo de Governança e Riscos
Aplicabilidade: Todos os colaboradores, prestadores de serviço, estagiários e sistemas integrados.

1. PRINCÍPIOS E CLASSIFICAÇÃO DA INFORMAÇÃO
Toda informação produzida ou custodiada pela companhia deve ser classificada em quatro níveis obrigatórios:
- PÚBLICA: materiais institucionais e comunicados de imprensa.
- INTERNA: manuais operacionais, comunicados de RH e atas de rotina.
- CONFIDENCIAL: contratos comerciais, folhas de pagamento, códigos-fonte proprietários e dados pessoais de clientes.
- RESTRITA (CRÍTICA): chaves criptográficas, credenciais de produção, segredos industriais e relatórios financeiros pré-divulgação.`
      },
      {
        page: 2,
        content: `2. CONTROLE DE ACESSO E AUTENTICAÇÃO
2.1. O acesso a sistemas corporativos segue estritamente o Princípio do Menor Privilégio (Least Privilege) e revisão trimestral de permissões.
2.2. A Autenticação Multifator (MFA) via aplicativo autenticador ou chave física FIDO2 é obrigatória para 100% dos colaboradores em e-mail, VPN, repositórios Git, nuvem e sistemas de IA.
2.3. Senhas de serviço ou contas compartilhadas são estritamente proibidas. Segredos e API Keys devem ser armazenados exclusivamente em cofres de segredos (Vault/KMS) e rotacionados a cada 90 dias.
2.4. Sessões inativas em painéis administrativos devem expirar automaticamente após 15 minutos.`
      },
      {
        page: 3,
        content: `3. USO SEGURO DE INTELIGÊNCIA ARTIFICIAL GENERATIVA
3.1. É proibido colar dados classificados como CONFIDENCIAIS ou RESTRITOS em ferramentas públicas de IA sem contrato corporativo de privacidade (Zero Data Retention).
3.2. Para análise de contratos, balanços e documentos internos, os colaboradores devem utilizar exclusivamente plataformas homologadas com modo híbrido ou execução local (Ollama/modelos on-premise) quando operarem offline ou com dados altamente sensíveis.
3.3. Todas as consultas realizadas no assistente corporativo devem manter rastreabilidade de fonte (documento e página) para auditoria jurídica e mitigação de alucinações.`
      },
      {
        page: 4,
        content: `4. RESPOSTA A INCIDENTES E RETENÇÃO DE LOGS
4.1. Qualquer suspeita de vazamento de dados, phishing ou comprometimento de credenciais deve ser reportada ao CSIRT interno (seguranca@empresa.com.br) em no máximo 2 horas após a detecção.
4.2. Em casos de incidente envolvendo dados pessoais sob a LGPD, o DPO deve conduzir a avaliação de risco e preparar a comunicação formal à ANPD e aos titulares afetados em até 24 horas (prazo interno de governança, mais rígido que o prazo legal de 3 dias úteis).
4.3. Logs de auditoria de acesso, autenticações e consultas em bases documentais devem ser armazenados de forma imutável pelo período mínimo de 5 (cinco) anos.`
      }
    ]
  },
  {
    id: "doc_relatorio_q3_2026",
    filename: "Relatorio_Financeiro_Q3_2026.pdf",
    file_type: "pdf",
    size_bytes: 218500,
    uploaded_at: "2026-10-15T11:15:00Z",
    pages: [
      {
        page: 1,
        content: `RELATÓRIO FINANCEIRO E OPERACIONAL — 3º TRIMESTRE DE 2026 (Q3 2026)
Diretoria de Finanças e Relações com Investidores | Documento Confidencial — Uso Executivo

1. DESTAQUES EXECUTIVOS DO TRIMESTRE
No Q3 2026, a companhia manteve trajetória acelerada de crescimento sustentável com forte disciplina de margem operacional:
- Receita Recorrente Anualizada (ARR): R$ 14,8 milhões (+42% na comparação anual YoY).
- Receita Líquida do Trimestre: R$ 3,65 milhões (+11,2% vs Q2 2026).
- Margem Bruta SaaS: 81,4% (ganho de +2,1 p.p. impulsionado pela arquitetura de IA Híbrida que reduziu custos de inferência em nuvem em 38%).
- EBITDA Ajustado: R$ 1,04 milhão, representando margem EBITDA de 28,5%.`
      },
      {
        page: 2,
        content: `2. MÉTRICAS DE CLIENTES, RETENÇÃO E EXPANSÃO
2.1. Base de Clientes Corporativos Ativos: 118 empresas (+14 novos contratos Enterprise fechados no trimestre).
2.2. Ticket Médio Mensal (ARPA): R$ 10.450,00 (+9,4% YoY devido à adoção do módulo de RAG Documental).
2.3. Retenção Líquida de Receita (NDR / Net Dollar Retention): 116,8%, refletindo forte expansão (upsell) na base instalada.
2.4. Churn Bruto de Receita: 1,1% ao mês; Churn Líquido de Receita: -2,4% (negativo, indicando que a expansão superou amplamente os cancelamentos).
2.5. CAC Payback médio: 8,2 meses, com relação LTV/CAC de 6,4x.`
      },
      {
        page: 3,
        content: `3. INVESTIMENTOS EM ENGENHARIA, IA E INFRAESTRUTURA
3.1. No acumulado de 2026 (9M26), foram investidos R$ 2,1 milhões em Pesquisa & Desenvolvimento (P&D), com foco em sistemas RAG de baixa latência, indexação vetorial local e automação de workflows corporativos.
3.2. A migração de consultas de rotina para roteamento híbrido (Gemini Flash + fallback local via Ollama) gerou economia direta de R$ 47.000 por mês em custos de API de nuvem, mantendo tempo médio de resposta abaixo de 1,4 segundo.
3.3. A equipe de Engenharia cresceu de 18 para 24 especialistas, com foco em Engenharia de IA, Python/FastAPI e Segurança de Dados.`
      },
      {
        page: 4,
        content: `4. POSIÇÃO DE CAIXA E PROJEÇÕES PARA Q4 2026 (GUIDANCE)
4.1. Posição de Caixa e Equivalentes em 30/09/2026: R$ 8,9 milhões, sem dívida bancária onerosa (dívida líquida negativa).
4.2. Geração de Caixa Operacional Livre (FCF) no Q3: R$ 890 mil.
4.3. Projeções (Guidance) para fechamento do Q4 2026:
- ARR alvo: entre R$ 16,5 milhões e R$ 17,2 milhões.
- Margem EBITDA alvo: entre 29% e 31%.
- Lançamento comercial previsto para Novembro/2026: conector nativo para ERP SAP/TOTVS e auditoria automatizada de contratos jurídicos em lote.`
      }
    ]
  }
];
