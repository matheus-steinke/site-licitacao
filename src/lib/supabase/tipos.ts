// Gerado pelo Supabase (generate_typescript_types) e ajustado por scripts/juntar-tipos.mjs.
// Não editar à mão: gere de novo depois de cada migration.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      admins_plataforma: {
        Row: {
          criado_em: string
          user_id: string
        }
        Insert: {
          criado_em?: string
          user_id: string
        }
        Update: {
          criado_em?: string
          user_id?: string
        }
        Relationships: []
      }
      buscas_salvas: {
        Row: {
          criado_em: string
          criado_por: string | null
          filtros: Json
          id: string
          nome: string
          org_id: string
        }
        Insert: {
          criado_em?: string
          criado_por?: string | null
          filtros: Json
          id?: string
          nome: string
          org_id: string
        }
        Update: {
          criado_em?: string
          criado_por?: string | null
          filtros?: Json
          id?: string
          nome?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "buscas_salvas_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_alertas: {
        Row: {
          compra_id: string
          criado_em: string
          envio_id: number | null
          evento_id: number | null
          id: number
          mensagem_id: number | null
          motivos: string[]
          nivel: string
          org_id: string
          palavras: string[]
          prazo_em: string | null
          prazo_tipo: string | null
          prazo_trecho: string | null
          quantidade: number
          regras: number
          visto_em: string | null
          visto_por: string | null
        }
        Insert: {
          compra_id: string
          criado_em?: string
          envio_id?: number | null
          evento_id?: number | null
          id?: never
          mensagem_id?: number | null
          motivos?: string[]
          nivel: string
          org_id: string
          palavras?: string[]
          prazo_em?: string | null
          prazo_tipo?: string | null
          prazo_trecho?: string | null
          quantidade?: number
          regras?: number
          visto_em?: string | null
          visto_por?: string | null
        }
        Update: {
          compra_id?: string
          criado_em?: string
          envio_id?: number | null
          evento_id?: number | null
          id?: never
          mensagem_id?: number | null
          motivos?: string[]
          nivel?: string
          org_id?: string
          palavras?: string[]
          prazo_em?: string | null
          prazo_tipo?: string | null
          prazo_trecho?: string | null
          quantidade?: number
          regras?: number
          visto_em?: string | null
          visto_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_alertas_compra_id_fkey"
            columns: ["compra_id"]
            isOneToOne: false
            referencedRelation: "compras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_alertas_envio_id_fkey"
            columns: ["envio_id"]
            isOneToOne: false
            referencedRelation: "claude_envios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_alertas_evento_id_fkey"
            columns: ["evento_id"]
            isOneToOne: false
            referencedRelation: "compra_eventos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_alertas_mensagem_id_fkey"
            columns: ["mensagem_id"]
            isOneToOne: false
            referencedRelation: "chat_mensagens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_alertas_org_id_compra_id_fkey"
            columns: ["org_id", "compra_id"]
            isOneToOne: false
            referencedRelation: "monitoramento_situacao"
            referencedColumns: ["org_id", "compra_id"]
          },
          {
            foreignKeyName: "chat_alertas_org_id_compra_id_fkey"
            columns: ["org_id", "compra_id"]
            isOneToOne: false
            referencedRelation: "oportunidades"
            referencedColumns: ["org_id", "compra_id"]
          },
          {
            foreignKeyName: "chat_alertas_org_id_compra_id_fkey"
            columns: ["org_id", "compra_id"]
            isOneToOne: false
            referencedRelation: "oportunidades_aprovadas"
            referencedColumns: ["org_id", "compra_id"]
          },
          {
            foreignKeyName: "chat_alertas_org_id_compra_id_fkey"
            columns: ["org_id", "compra_id"]
            isOneToOne: false
            referencedRelation: "oportunidades_lista"
            referencedColumns: ["org_id", "compra_id"]
          },
          {
            foreignKeyName: "chat_alertas_org_id_compra_id_fkey"
            columns: ["org_id", "compra_id"]
            isOneToOne: false
            referencedRelation: "quadro_cartoes"
            referencedColumns: ["org_id", "compra_id"]
          },
          {
            foreignKeyName: "chat_alertas_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_mensagens: {
        Row: {
          alertas_em: string | null
          categoria: number | null
          chave_mensagem: string
          compra_id: string
          destinatario: string | null
          enviada_em: string
          id: number
          item: string | null
          origem: string
          recebida_em: string
          tem_destinatario: boolean
          texto: string
          tipo_remetente: number | null
        }
        Insert: {
          alertas_em?: string | null
          categoria?: number | null
          chave_mensagem: string
          compra_id: string
          destinatario?: string | null
          enviada_em: string
          id?: never
          item?: string | null
          origem: string
          recebida_em?: string
          tem_destinatario?: boolean
          texto: string
          tipo_remetente?: number | null
        }
        Update: {
          alertas_em?: string | null
          categoria?: number | null
          chave_mensagem?: string
          compra_id?: string
          destinatario?: string | null
          enviada_em?: string
          id?: never
          item?: string | null
          origem?: string
          recebida_em?: string
          tem_destinatario?: boolean
          texto?: string
          tipo_remetente?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_mensagens_compra_id_fkey"
            columns: ["compra_id"]
            isOneToOne: false
            referencedRelation: "compras"
            referencedColumns: ["id"]
          },
        ]
      }
      claude_envios: {
        Row: {
          compra_id: string | null
          concluido_em: string | null
          contexto: number[]
          criado_em: string
          erro: string | null
          id: number
          mensagens: number[]
          motivos: string[]
          org_id: string
          pedido_por: string | null
          sessao_url: string | null
          situacao: string
          tentado_em: string | null
          tentativas: number
          tipo: string
        }
        Insert: {
          compra_id?: string | null
          concluido_em?: string | null
          contexto?: number[]
          criado_em?: string
          erro?: string | null
          id?: never
          mensagens?: number[]
          motivos?: string[]
          org_id: string
          pedido_por?: string | null
          sessao_url?: string | null
          situacao?: string
          tentado_em?: string | null
          tentativas?: number
          tipo: string
        }
        Update: {
          compra_id?: string | null
          concluido_em?: string | null
          contexto?: number[]
          criado_em?: string
          erro?: string | null
          id?: never
          mensagens?: number[]
          motivos?: string[]
          org_id?: string
          pedido_por?: string | null
          sessao_url?: string | null
          situacao?: string
          tentado_em?: string | null
          tentativas?: number
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "claude_envios_compra_id_fkey"
            columns: ["compra_id"]
            isOneToOne: false
            referencedRelation: "compras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claude_envios_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      claude_tarefas: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          chave_em: string
          endereco: string
          ligado: boolean
          ligado_em: string
          org_id: string
        }
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          chave_em?: string
          endereco: string
          ligado?: boolean
          ligado_em?: string
          org_id: string
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          chave_em?: string
          endereco?: string
          ligado?: boolean
          ligado_em?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "claude_tarefas_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      coletor_erros: {
        Row: {
          criado_em: string
          etapa: string
          id: string
          mensagem: string
          rodada_id: string
          status_http: number | null
          url: string | null
        }
        Insert: {
          criado_em?: string
          etapa: string
          id?: string
          mensagem: string
          rodada_id: string
          status_http?: number | null
          url?: string | null
        }
        Update: {
          criado_em?: string
          etapa?: string
          id?: string
          mensagem?: string
          rodada_id?: string
          status_http?: number | null
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "coletor_erros_rodada_id_fkey"
            columns: ["rodada_id"]
            isOneToOne: false
            referencedRelation: "coletor_rodadas"
            referencedColumns: ["id"]
          },
        ]
      }
      coletor_rodadas: {
        Row: {
          alteracoes: number
          compras_atualizadas: number
          compras_descartadas: number
          compras_encontradas: number
          compras_novas: number
          compras_pendentes: number
          erros: number
          finalizado_em: string | null
          fonte: string | null
          id: string
          iniciado_em: string
          mensagem: string | null
          origem: string
          status: string
          termos_buscados: number
        }
        Insert: {
          alteracoes?: number
          compras_atualizadas?: number
          compras_descartadas?: number
          compras_encontradas?: number
          compras_novas?: number
          compras_pendentes?: number
          erros?: number
          finalizado_em?: string | null
          fonte?: string | null
          id?: string
          iniciado_em?: string
          mensagem?: string | null
          origem?: string
          status?: string
          termos_buscados?: number
        }
        Update: {
          alteracoes?: number
          compras_atualizadas?: number
          compras_descartadas?: number
          compras_encontradas?: number
          compras_novas?: number
          compras_pendentes?: number
          erros?: number
          finalizado_em?: string | null
          fonte?: string | null
          id?: string
          iniciado_em?: string
          mensagem?: string | null
          origem?: string
          status?: string
          termos_buscados?: number
        }
        Relationships: []
      }
      compra_acompanhamento: {
        Row: {
          compra_id: string
          conferido_em: string | null
          criado_em: string
          erro: string | null
          erros_seguidos: number
          historico_ate: string | null
          historico_total: number
          primeira_em: string | null
          tentado_em: string | null
        }
        Insert: {
          compra_id: string
          conferido_em?: string | null
          criado_em?: string
          erro?: string | null
          erros_seguidos?: number
          historico_ate?: string | null
          historico_total?: number
          primeira_em?: string | null
          tentado_em?: string | null
        }
        Update: {
          compra_id?: string
          conferido_em?: string | null
          criado_em?: string
          erro?: string | null
          erros_seguidos?: number
          historico_ate?: string | null
          historico_total?: number
          primeira_em?: string | null
          tentado_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "compra_acompanhamento_compra_id_fkey"
            columns: ["compra_id"]
            isOneToOne: true
            referencedRelation: "compras"
            referencedColumns: ["id"]
          },
        ]
      }
      compra_alteracoes: {
        Row: {
          campo: string
          compra_id: string
          detectado_em: string
          id: string
          valor_anterior: string | null
          valor_novo: string | null
        }
        Insert: {
          campo: string
          compra_id: string
          detectado_em?: string
          id?: string
          valor_anterior?: string | null
          valor_novo?: string | null
        }
        Update: {
          campo?: string
          compra_id?: string
          detectado_em?: string
          id?: string
          valor_anterior?: string | null
          valor_novo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "compra_alteracoes_compra_id_fkey"
            columns: ["compra_id"]
            isOneToOne: false
            referencedRelation: "compras"
            referencedColumns: ["id"]
          },
        ]
      }
      compra_arquivos: {
        Row: {
          compra_id: string
          criado_em: string
          id: string
          publicado_em: string | null
          sequencial_documento: number
          tipo_documento: string | null
          titulo: string | null
          url: string
        }
        Insert: {
          compra_id: string
          criado_em?: string
          id?: string
          publicado_em?: string | null
          sequencial_documento: number
          tipo_documento?: string | null
          titulo?: string | null
          url: string
        }
        Update: {
          compra_id?: string
          criado_em?: string
          id?: string
          publicado_em?: string | null
          sequencial_documento?: number
          tipo_documento?: string | null
          titulo?: string | null
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "compra_arquivos_compra_id_fkey"
            columns: ["compra_id"]
            isOneToOne: false
            referencedRelation: "compras"
            referencedColumns: ["id"]
          },
        ]
      }
      compra_editais: {
        Row: {
          alertas: Json
          arquivos_lidos: number
          arquivos_total: number
          assinatura: string
          compra_id: string
          criado_em: string
          erro: string | null
          lido_em: string
          status: string
          tentativas: number
          termos: string[]
          termos_assinatura: string | null
          trechos: Json
          versao: number
        }
        Insert: {
          alertas?: Json
          arquivos_lidos?: number
          arquivos_total?: number
          assinatura: string
          compra_id: string
          criado_em?: string
          erro?: string | null
          lido_em?: string
          status: string
          tentativas?: number
          termos?: string[]
          termos_assinatura?: string | null
          trechos?: Json
          versao: number
        }
        Update: {
          alertas?: Json
          arquivos_lidos?: number
          arquivos_total?: number
          assinatura?: string
          compra_id?: string
          criado_em?: string
          erro?: string | null
          lido_em?: string
          status?: string
          tentativas?: number
          termos?: string[]
          termos_assinatura?: string | null
          trechos?: Json
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "compra_editais_compra_id_fkey"
            columns: ["compra_id"]
            isOneToOne: true
            referencedRelation: "compras"
            referencedColumns: ["id"]
          },
        ]
      }
      compra_eventos: {
        Row: {
          alertas_em: string | null
          chave: string
          compra_id: string
          criado_em: string
          detalhes: Json
          id: number
          inicial: boolean
          item: number | null
          ocorrido_em: string
          tipo: string
        }
        Insert: {
          alertas_em?: string | null
          chave: string
          compra_id: string
          criado_em?: string
          detalhes?: Json
          id?: never
          inicial?: boolean
          item?: number | null
          ocorrido_em: string
          tipo: string
        }
        Update: {
          alertas_em?: string | null
          chave?: string
          compra_id?: string
          criado_em?: string
          detalhes?: Json
          id?: never
          inicial?: boolean
          item?: number | null
          ocorrido_em?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "compra_eventos_compra_id_fkey"
            columns: ["compra_id"]
            isOneToOne: false
            referencedRelation: "compras"
            referencedColumns: ["id"]
          },
        ]
      }
      compra_item_segmentos: {
        Row: {
          item_id: string
          segmento_id: string
        }
        Insert: {
          item_id: string
          segmento_id: string
        }
        Update: {
          item_id?: string
          segmento_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "compra_item_segmentos_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "compra_itens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "compra_item_segmentos_segmento_id_fkey"
            columns: ["segmento_id"]
            isOneToOne: false
            referencedRelation: "segmentos"
            referencedColumns: ["id"]
          },
        ]
      }
      compra_itens: {
        Row: {
          atualizado_em: string
          compra_id: string
          criado_em: string
          descricao: string
          exclusivo_me_epp: boolean
          grupo: string | null
          id: string
          material_ou_servico: string | null
          numero_item: number
          quantidade: number | null
          situacao_item: string | null
          tipo_beneficio_id: number | null
          unidade: string | null
          valor_total: number | null
          valor_unitario_estimado: number | null
        }
        Insert: {
          atualizado_em?: string
          compra_id: string
          criado_em?: string
          descricao: string
          exclusivo_me_epp?: boolean
          grupo?: string | null
          id?: string
          material_ou_servico?: string | null
          numero_item: number
          quantidade?: number | null
          situacao_item?: string | null
          tipo_beneficio_id?: number | null
          unidade?: string | null
          valor_total?: number | null
          valor_unitario_estimado?: number | null
        }
        Update: {
          atualizado_em?: string
          compra_id?: string
          criado_em?: string
          descricao?: string
          exclusivo_me_epp?: boolean
          grupo?: string | null
          id?: string
          material_ou_servico?: string | null
          numero_item?: number
          quantidade?: number | null
          situacao_item?: string | null
          tipo_beneficio_id?: number | null
          unidade?: string | null
          valor_total?: number | null
          valor_unitario_estimado?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "compra_itens_compra_id_fkey"
            columns: ["compra_id"]
            isOneToOne: false
            referencedRelation: "compras"
            referencedColumns: ["id"]
          },
        ]
      }
      compras: {
        Row: {
          ano: number
          area_saude: boolean | null
          atualizado_em: string
          classificacao_versao: string | null
          codigo_ibge: string | null
          coletado_em: string
          conteudo_alterado_em: string
          controle_pncp: string
          data_abertura_proposta: string | null
          data_disputa: string | null
          data_publicacao: string | null
          exemplo: boolean
          id: string
          itens_coletados_em: string | null
          itens_removidos_em: string | null
          link_sistema_origem: string | null
          modalidade_id: number
          modalidade_nome: string
          modo_disputa: string | null
          municipio: string | null
          numero_compra: string | null
          objeto: string
          orgao_cnpj: string
          pncp_atualizado_em: string | null
          processo: string | null
          publicado_por: string | null
          publicado_por_em: string | null
          segmento_ids: string[]
          sequencial: number
          situacao_id: number
          srp: boolean | null
          tentativas_itens: number
          uf: string
          unidade_codigo: string | null
          unidade_nome: string | null
          valor_total_estimado: number | null
          verificado_em: string | null
        }
        Insert: {
          ano: number
          area_saude?: boolean | null
          atualizado_em?: string
          classificacao_versao?: string | null
          codigo_ibge?: string | null
          coletado_em?: string
          conteudo_alterado_em?: string
          controle_pncp: string
          data_abertura_proposta?: string | null
          data_disputa?: string | null
          data_publicacao?: string | null
          exemplo?: boolean
          id?: string
          itens_coletados_em?: string | null
          itens_removidos_em?: string | null
          link_sistema_origem?: string | null
          modalidade_id: number
          modalidade_nome: string
          modo_disputa?: string | null
          municipio?: string | null
          numero_compra?: string | null
          objeto: string
          orgao_cnpj: string
          pncp_atualizado_em?: string | null
          processo?: string | null
          publicado_por?: string | null
          publicado_por_em?: string | null
          segmento_ids?: string[]
          sequencial: number
          situacao_id?: number
          srp?: boolean | null
          tentativas_itens?: number
          uf: string
          unidade_codigo?: string | null
          unidade_nome?: string | null
          valor_total_estimado?: number | null
          verificado_em?: string | null
        }
        Update: {
          ano?: number
          area_saude?: boolean | null
          atualizado_em?: string
          classificacao_versao?: string | null
          codigo_ibge?: string | null
          coletado_em?: string
          conteudo_alterado_em?: string
          controle_pncp?: string
          data_abertura_proposta?: string | null
          data_disputa?: string | null
          data_publicacao?: string | null
          exemplo?: boolean
          id?: string
          itens_coletados_em?: string | null
          itens_removidos_em?: string | null
          link_sistema_origem?: string | null
          modalidade_id?: number
          modalidade_nome?: string
          modo_disputa?: string | null
          municipio?: string | null
          numero_compra?: string | null
          objeto?: string
          orgao_cnpj?: string
          pncp_atualizado_em?: string | null
          processo?: string | null
          publicado_por?: string | null
          publicado_por_em?: string | null
          segmento_ids?: string[]
          sequencial?: number
          situacao_id?: number
          srp?: boolean | null
          tentativas_itens?: number
          uf?: string
          unidade_codigo?: string | null
          unidade_nome?: string | null
          valor_total_estimado?: number | null
          verificado_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "compras_orgao_cnpj_fkey"
            columns: ["orgao_cnpj"]
            isOneToOne: false
            referencedRelation: "orgaos"
            referencedColumns: ["cnpj"]
          },
        ]
      }
      convites: {
        Row: {
          aceito_em: string | null
          convidado_por: string | null
          criado_em: string
          email: string
          expira_em: string
          id: string
          org_id: string
        }
        Insert: {
          aceito_em?: string | null
          convidado_por?: string | null
          criado_em?: string
          email: string
          expira_em?: string
          id?: string
          org_id: string
        }
        Update: {
          aceito_em?: string | null
          convidado_por?: string | null
          criado_em?: string
          email?: string
          expira_em?: string
          id?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "convites_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      email_envios: {
        Row: {
          atualizado_em: string
          criado_em: string
          destinatarios: number
          dia: string
          erro: string | null
          id: string
          oportunidades: number
          org_id: string
          status: string
          tipo: string
        }
        Insert: {
          atualizado_em?: string
          criado_em?: string
          destinatarios?: number
          dia: string
          erro?: string | null
          id?: string
          oportunidades?: number
          org_id: string
          status: string
          tipo: string
        }
        Update: {
          atualizado_em?: string
          criado_em?: string
          destinatarios?: number
          dia?: string
          erro?: string | null
          id?: string
          oportunidades?: number
          org_id?: string
          status?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_envios_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      extensao_ligacoes: {
        Row: {
          criado_em: string
          desligado_em: string | null
          desligado_por: string | null
          id: string
          nome: string
          org_id: string
          ultimo_uso_em: string | null
          user_id: string
          versao: string | null
        }
        Insert: {
          criado_em?: string
          desligado_em?: string | null
          desligado_por?: string | null
          id?: string
          nome: string
          org_id: string
          ultimo_uso_em?: string | null
          user_id: string
          versao?: string | null
        }
        Update: {
          criado_em?: string
          desligado_em?: string | null
          desligado_por?: string | null
          id?: string
          nome?: string
          org_id?: string
          ultimo_uso_em?: string | null
          user_id?: string
          versao?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "extensao_ligacoes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extensao_ligacoes_org_id_user_id_fkey"
            columns: ["org_id", "user_id"]
            isOneToOne: false
            referencedRelation: "membros"
            referencedColumns: ["org_id", "user_id"]
          },
        ]
      }
      importacoes: {
        Row: {
          alterados: number
          arquivo_nome: string
          com_erro: number
          criado_em: string
          excluidos: number
          id: string
          incluidos: number
          modo: string
          org_id: string
          relatorio: Json
          sem_mudanca: number
          total_linhas: number
          user_id: string | null
        }
        Insert: {
          alterados?: number
          arquivo_nome: string
          com_erro?: number
          criado_em?: string
          excluidos?: number
          id?: string
          incluidos?: number
          modo: string
          org_id: string
          relatorio?: Json
          sem_mudanca?: number
          total_linhas?: number
          user_id?: string | null
        }
        Update: {
          alterados?: number
          arquivo_nome?: string
          com_erro?: number
          criado_em?: string
          excluidos?: number
          id?: string
          incluidos?: number
          modo?: string
          org_id?: string
          relatorio?: Json
          sem_mudanca?: number
          total_linhas?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "importacoes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      integracao_vinculos: {
        Row: {
          atualizado_em: string
          criado_em: string
          dados: Json
          erro: string | null
          id: string
          id_externo: string | null
          link: string | null
          oportunidade_id: string
          org_id: string
          provedor: string
          situacao: string
          tipo: string
        }
        Insert: {
          atualizado_em?: string
          criado_em?: string
          dados?: Json
          erro?: string | null
          id?: string
          id_externo?: string | null
          link?: string | null
          oportunidade_id: string
          org_id: string
          provedor: string
          situacao?: string
          tipo: string
        }
        Update: {
          atualizado_em?: string
          criado_em?: string
          dados?: Json
          erro?: string | null
          id?: string
          id_externo?: string | null
          link?: string | null
          oportunidade_id?: string
          org_id?: string
          provedor?: string
          situacao?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "integracao_vinculos_oportunidade_id_org_id_fkey"
            columns: ["oportunidade_id", "org_id"]
            isOneToOne: false
            referencedRelation: "monitoramento_situacao"
            referencedColumns: ["oportunidade_id", "org_id"]
          },
          {
            foreignKeyName: "integracao_vinculos_oportunidade_id_org_id_fkey"
            columns: ["oportunidade_id", "org_id"]
            isOneToOne: false
            referencedRelation: "oportunidades"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "integracao_vinculos_oportunidade_id_org_id_fkey"
            columns: ["oportunidade_id", "org_id"]
            isOneToOne: false
            referencedRelation: "oportunidades_aprovadas"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "integracao_vinculos_oportunidade_id_org_id_fkey"
            columns: ["oportunidade_id", "org_id"]
            isOneToOne: false
            referencedRelation: "oportunidades_lista"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "integracao_vinculos_oportunidade_id_org_id_fkey"
            columns: ["oportunidade_id", "org_id"]
            isOneToOne: false
            referencedRelation: "quadro_cartoes"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "integracao_vinculos_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      integracoes: {
        Row: {
          agenda_ativa: boolean
          agenda_id: string
          atualizado_em: string
          automatico: boolean
          conectado_em: string
          conectado_por: string | null
          conta: string | null
          credenciais: string
          drive_ativo: boolean
          erro: string | null
          escopos: string[]
          id: string
          org_id: string
          pasta_raiz_id: string | null
          pasta_raiz_nome: string
          provedor: string
        }
        Insert: {
          agenda_ativa?: boolean
          agenda_id?: string
          atualizado_em?: string
          automatico?: boolean
          conectado_em?: string
          conectado_por?: string | null
          conta?: string | null
          credenciais: string
          drive_ativo?: boolean
          erro?: string | null
          escopos?: string[]
          id?: string
          org_id: string
          pasta_raiz_id?: string | null
          pasta_raiz_nome?: string
          provedor: string
        }
        Update: {
          agenda_ativa?: boolean
          agenda_id?: string
          atualizado_em?: string
          automatico?: boolean
          conectado_em?: string
          conectado_por?: string | null
          conta?: string | null
          credenciais?: string
          drive_ativo?: boolean
          erro?: string | null
          escopos?: string[]
          id?: string
          org_id?: string
          pasta_raiz_id?: string | null
          pasta_raiz_nome?: string
          provedor?: string
        }
        Relationships: [
          {
            foreignKeyName: "integracoes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      membros: {
        Row: {
          criado_em: string
          email: string
          nome: string | null
          org_id: string
          papel: Database["public"]["Enums"]["papel_membro"]
          recebe_email_diario: boolean
          user_id: string
        }
        Insert: {
          criado_em?: string
          email: string
          nome?: string | null
          org_id: string
          papel?: Database["public"]["Enums"]["papel_membro"]
          recebe_email_diario?: boolean
          user_id: string
        }
        Update: {
          criado_em?: string
          email?: string
          nome?: string | null
          org_id?: string
          papel?: Database["public"]["Enums"]["papel_membro"]
          recebe_email_diario?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "membros_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      monitoramento_compras: {
        Row: {
          ativo_em: string
          chave_compra: string
          compra_id: string
          conferido_em: string | null
          criado_em: string
          desde_chat: string | null
          desde_diligencias: string | null
          diligencias_em: string | null
          erro: string | null
          erros_seguidos: number
          mensagens: number
          tentado_em: string | null
          ultima_mensagem_em: string | null
        }
        Insert: {
          ativo_em?: string
          chave_compra: string
          compra_id: string
          conferido_em?: string | null
          criado_em?: string
          desde_chat?: string | null
          desde_diligencias?: string | null
          diligencias_em?: string | null
          erro?: string | null
          erros_seguidos?: number
          mensagens?: number
          tentado_em?: string | null
          ultima_mensagem_em?: string | null
        }
        Update: {
          ativo_em?: string
          chave_compra?: string
          compra_id?: string
          conferido_em?: string | null
          criado_em?: string
          desde_chat?: string | null
          desde_diligencias?: string | null
          diligencias_em?: string | null
          erro?: string | null
          erros_seguidos?: number
          mensagens?: number
          tentado_em?: string | null
          ultima_mensagem_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "monitoramento_compras_compra_id_fkey"
            columns: ["compra_id"]
            isOneToOne: true
            referencedRelation: "compras"
            referencedColumns: ["id"]
          },
        ]
      }
      monitoramento_config: {
        Row: {
          atualizado_em: string
          id: boolean
          ligado: boolean
          rodada_em: string | null
          rodada_ok_em: string | null
          rodada_resumo: Json | null
          url_do_robo: string | null
          url_do_site: string | null
        }
        Insert: {
          atualizado_em?: string
          id?: boolean
          ligado?: boolean
          rodada_em?: string | null
          rodada_ok_em?: string | null
          rodada_resumo?: Json | null
          url_do_robo?: string | null
          url_do_site?: string | null
        }
        Update: {
          atualizado_em?: string
          id?: boolean
          ligado?: boolean
          rodada_em?: string | null
          rodada_ok_em?: string | null
          rodada_resumo?: Json | null
          url_do_robo?: string | null
          url_do_site?: string | null
        }
        Relationships: []
      }
      monitoramento_consumo: {
        Row: {
          chave_compra: string
          compra_id: string | null
          org_id: string
          periodo: string
          primeira_em: string
        }
        Insert: {
          chave_compra: string
          compra_id?: string | null
          org_id: string
          periodo: string
          primeira_em?: string
        }
        Update: {
          chave_compra?: string
          compra_id?: string | null
          org_id?: string
          periodo?: string
          primeira_em?: string
        }
        Relationships: [
          {
            foreignKeyName: "monitoramento_consumo_compra_id_fkey"
            columns: ["compra_id"]
            isOneToOne: false
            referencedRelation: "compras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "monitoramento_consumo_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      oportunidade_itens: {
        Row: {
          alertas: string[]
          detalhe: Json
          item_id: string
          lote: string | null
          nivel: string
          oportunidade_id: string
          org_id: string
          produto_id: string
          score: number
        }
        Insert: {
          alertas?: string[]
          detalhe?: Json
          item_id: string
          lote?: string | null
          nivel: string
          oportunidade_id: string
          org_id: string
          produto_id: string
          score: number
        }
        Update: {
          alertas?: string[]
          detalhe?: Json
          item_id?: string
          lote?: string | null
          nivel?: string
          oportunidade_id?: string
          org_id?: string
          produto_id?: string
          score?: number
        }
        Relationships: [
          {
            foreignKeyName: "oportunidade_itens_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "compra_itens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oportunidade_itens_oportunidade_id_org_id_fkey"
            columns: ["oportunidade_id", "org_id"]
            isOneToOne: false
            referencedRelation: "monitoramento_situacao"
            referencedColumns: ["oportunidade_id", "org_id"]
          },
          {
            foreignKeyName: "oportunidade_itens_oportunidade_id_org_id_fkey"
            columns: ["oportunidade_id", "org_id"]
            isOneToOne: false
            referencedRelation: "oportunidades"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "oportunidade_itens_oportunidade_id_org_id_fkey"
            columns: ["oportunidade_id", "org_id"]
            isOneToOne: false
            referencedRelation: "oportunidades_aprovadas"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "oportunidade_itens_oportunidade_id_org_id_fkey"
            columns: ["oportunidade_id", "org_id"]
            isOneToOne: false
            referencedRelation: "oportunidades_lista"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "oportunidade_itens_oportunidade_id_org_id_fkey"
            columns: ["oportunidade_id", "org_id"]
            isOneToOne: false
            referencedRelation: "quadro_cartoes"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "oportunidade_itens_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oportunidade_itens_produto_id_org_id_fkey"
            columns: ["produto_id", "org_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["id", "org_id"]
          },
        ]
      }
      oportunidades: {
        Row: {
          alertas: Json
          ata_assinatura: string | null
          ata_renovacao: string | null
          ata_vigencia: string | null
          atualizado_em: string
          compra_id: string
          criado_em: string
          decidido_em: string | null
          decidido_por: string | null
          id: string
          itens_a_verificar: number
          itens_compativeis: number
          itens_do_segmento: number
          itens_por_segmento: Json
          monitorar: string
          motivo_descarte: string | null
          nota: number | null
          nota_detalhes: Json | null
          nota_faixa: string | null
          observacoes: string | null
          org_id: string
          prazo_acao: string | null
          prioridade: number
          proxima_acao: string | null
          quadro_status_em: string | null
          quadro_status_id: string | null
          responsavel_id: string | null
          score: number
          segmento_ids: string[]
          status: Database["public"]["Enums"]["status_oportunidade"]
          triada_em: string
          valor_estimado: number
          valor_ganho: number | null
        }
        Insert: {
          alertas?: Json
          ata_assinatura?: string | null
          ata_renovacao?: string | null
          ata_vigencia?: string | null
          atualizado_em?: string
          compra_id: string
          criado_em?: string
          decidido_em?: string | null
          decidido_por?: string | null
          id?: string
          itens_a_verificar?: number
          itens_compativeis?: number
          itens_do_segmento?: number
          itens_por_segmento?: Json
          monitorar?: string
          motivo_descarte?: string | null
          nota?: number | null
          nota_detalhes?: Json | null
          nota_faixa?: string | null
          observacoes?: string | null
          org_id: string
          prazo_acao?: string | null
          prioridade: number
          proxima_acao?: string | null
          quadro_status_em?: string | null
          quadro_status_id?: string | null
          responsavel_id?: string | null
          score?: number
          segmento_ids?: string[]
          status?: Database["public"]["Enums"]["status_oportunidade"]
          triada_em?: string
          valor_estimado?: number
          valor_ganho?: number | null
        }
        Update: {
          alertas?: Json
          ata_assinatura?: string | null
          ata_renovacao?: string | null
          ata_vigencia?: string | null
          atualizado_em?: string
          compra_id?: string
          criado_em?: string
          decidido_em?: string | null
          decidido_por?: string | null
          id?: string
          itens_a_verificar?: number
          itens_compativeis?: number
          itens_do_segmento?: number
          itens_por_segmento?: Json
          monitorar?: string
          motivo_descarte?: string | null
          nota?: number | null
          nota_detalhes?: Json | null
          nota_faixa?: string | null
          observacoes?: string | null
          org_id?: string
          prazo_acao?: string | null
          prioridade?: number
          proxima_acao?: string | null
          quadro_status_em?: string | null
          quadro_status_id?: string | null
          responsavel_id?: string | null
          score?: number
          segmento_ids?: string[]
          status?: Database["public"]["Enums"]["status_oportunidade"]
          triada_em?: string
          valor_estimado?: number
          valor_ganho?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "oportunidades_compra_id_fkey"
            columns: ["compra_id"]
            isOneToOne: false
            referencedRelation: "compras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oportunidades_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oportunidades_quadro_status_fkey"
            columns: ["quadro_status_id", "org_id"]
            isOneToOne: false
            referencedRelation: "quadro_status"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "oportunidades_responsavel_fkey"
            columns: ["org_id", "responsavel_id"]
            isOneToOne: false
            referencedRelation: "membros"
            referencedColumns: ["org_id", "user_id"]
          },
        ]
      }
      organizacao_exclusoes: {
        Row: {
          criado_em: string
          id: string
          org_id: string
          termo: string
        }
        Insert: {
          criado_em?: string
          id?: string
          org_id: string
          termo: string
        }
        Update: {
          criado_em?: string
          id?: string
          org_id?: string
          termo?: string
        }
        Relationships: [
          {
            foreignKeyName: "organizacao_exclusoes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      organizacao_segmentos: {
        Row: {
          criado_em: string
          org_id: string
          segmento_id: string
        }
        Insert: {
          criado_em?: string
          org_id: string
          segmento_id: string
        }
        Update: {
          criado_em?: string
          org_id?: string
          segmento_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organizacao_segmentos_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organizacao_segmentos_segmento_id_fkey"
            columns: ["segmento_id"]
            isOneToOne: false
            referencedRelation: "segmentos"
            referencedColumns: ["id"]
          },
        ]
      }
      organizacoes: {
        Row: {
          alerta_palavras: string[]
          atualizado_em: string
          cnpj: string
          criado_em: string
          email_diario: boolean
          email_diario_hora: number
          id: string
          limite_monitoramento: number
          onboarding_concluido_em: string | null
          plano: string
          porte: Database["public"]["Enums"]["porte_empresa"]
          proposta_grupo_marca: string | null
          proposta_grupo_modelo: string | null
          proposta_grupo_valor: number | null
          razao_social: string
          score_compativel: number
          score_verificar: number
          triada_em: string | null
          triagem_config_em: string
          triagem_feita_config_em: string | null
          triagem_marca: string | null
          triagem_motor: number | null
          ufs: string[]
        }
        Insert: {
          alerta_palavras?: string[]
          atualizado_em?: string
          cnpj: string
          criado_em?: string
          email_diario?: boolean
          email_diario_hora?: number
          id?: string
          limite_monitoramento?: number
          onboarding_concluido_em?: string | null
          plano?: string
          porte: Database["public"]["Enums"]["porte_empresa"]
          proposta_grupo_marca?: string | null
          proposta_grupo_modelo?: string | null
          proposta_grupo_valor?: number | null
          razao_social: string
          score_compativel?: number
          score_verificar?: number
          triada_em?: string | null
          triagem_config_em?: string
          triagem_feita_config_em?: string | null
          triagem_marca?: string | null
          triagem_motor?: number | null
          ufs?: string[]
        }
        Update: {
          alerta_palavras?: string[]
          atualizado_em?: string
          cnpj?: string
          criado_em?: string
          email_diario?: boolean
          email_diario_hora?: number
          id?: string
          limite_monitoramento?: number
          onboarding_concluido_em?: string | null
          plano?: string
          porte?: Database["public"]["Enums"]["porte_empresa"]
          proposta_grupo_marca?: string | null
          proposta_grupo_modelo?: string | null
          proposta_grupo_valor?: number | null
          razao_social?: string
          score_compativel?: number
          score_verificar?: number
          triada_em?: string | null
          triagem_config_em?: string
          triagem_feita_config_em?: string | null
          triagem_marca?: string | null
          triagem_motor?: number | null
          ufs?: string[]
        }
        Relationships: []
      }
      orgaos: {
        Row: {
          atualizado_em: string
          cnpj: string
          criado_em: string
          esfera: string | null
          poder: string | null
          razao_social: string
        }
        Insert: {
          atualizado_em?: string
          cnpj: string
          criado_em?: string
          esfera?: string | null
          poder?: string | null
          razao_social: string
        }
        Update: {
          atualizado_em?: string
          cnpj?: string
          criado_em?: string
          esfera?: string | null
          poder?: string | null
          razao_social?: string
        }
        Relationships: []
      }
      produto_arquivos: {
        Row: {
          caminho: string
          criado_em: string
          enviado_por: string | null
          id: string
          nome: string
          org_id: string
          produto_id: string
          tamanho: number
          tipo: string
          tipo_mime: string | null
        }
        Insert: {
          caminho: string
          criado_em?: string
          enviado_por?: string | null
          id?: string
          nome: string
          org_id: string
          produto_id: string
          tamanho: number
          tipo: string
          tipo_mime?: string | null
        }
        Update: {
          caminho?: string
          criado_em?: string
          enviado_por?: string | null
          id?: string
          nome?: string
          org_id?: string
          produto_id?: string
          tamanho?: number
          tipo?: string
          tipo_mime?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "produto_arquivos_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "produto_arquivos_produto_id_fkey"
            columns: ["produto_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["id"]
          },
        ]
      }
      produtos: {
        Row: {
          atualizado_em: string
          busca: string | null
          codigo: string
          criado_em: string
          fabricante: string | null
          id: string
          lance_minimo: number
          marca: string | null
          medidas: string | null
          nome: string
          org_id: string
          palavras_chave: string[]
          preco_proposta: number
          referencia: string
          registro_anvisa: string | null
          segmento_id: string | null
        }
        Insert: {
          atualizado_em?: string
          busca?: never
          codigo: string
          criado_em?: string
          fabricante?: string | null
          id?: string
          lance_minimo: number
          marca?: string | null
          medidas?: string | null
          nome: string
          org_id: string
          palavras_chave?: string[]
          preco_proposta: number
          referencia: string
          registro_anvisa?: string | null
          segmento_id?: string | null
        }
        Update: {
          atualizado_em?: string
          busca?: never
          codigo?: string
          criado_em?: string
          fabricante?: string | null
          id?: string
          lance_minimo?: number
          marca?: string | null
          medidas?: string | null
          nome?: string
          org_id?: string
          palavras_chave?: string[]
          preco_proposta?: number
          referencia?: string
          registro_anvisa?: string | null
          segmento_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "produtos_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "produtos_segmento_id_fkey"
            columns: ["segmento_id"]
            isOneToOne: false
            referencedRelation: "segmentos"
            referencedColumns: ["id"]
          },
        ]
      }
      proposta_declaracoes: {
        Row: {
          aceitar_termo: boolean
          autorizado_em: string
          autorizado_nome: string | null
          autorizado_por: string | null
          equidade: boolean | null
          integridade: boolean | null
          org_id: string
          termo_versao: string
        }
        Insert: {
          aceitar_termo?: boolean
          autorizado_em?: string
          autorizado_nome?: string | null
          autorizado_por?: string | null
          equidade?: boolean | null
          integridade?: boolean | null
          org_id: string
          termo_versao: string
        }
        Update: {
          aceitar_termo?: boolean
          autorizado_em?: string
          autorizado_nome?: string | null
          autorizado_por?: string | null
          equidade?: boolean | null
          integridade?: boolean | null
          org_id?: string
          termo_versao?: string
        }
        Relationships: [
          {
            foreignKeyName: "proposta_declaracoes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      proposta_declaracoes_historico: {
        Row: {
          aceitar_termo: boolean
          autorizado_em: string
          autorizado_nome: string | null
          autorizado_por: string | null
          equidade: boolean | null
          id: number
          integridade: boolean | null
          org_id: string
          termo_versao: string
        }
        Insert: {
          aceitar_termo: boolean
          autorizado_em?: string
          autorizado_nome?: string | null
          autorizado_por?: string | null
          equidade?: boolean | null
          id?: never
          integridade?: boolean | null
          org_id: string
          termo_versao: string
        }
        Update: {
          aceitar_termo?: boolean
          autorizado_em?: string
          autorizado_nome?: string | null
          autorizado_por?: string | null
          equidade?: boolean | null
          id?: never
          integridade?: boolean | null
          org_id?: string
          termo_versao?: string
        }
        Relationships: [
          {
            foreignKeyName: "proposta_declaracoes_historico_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      proposta_itens: {
        Row: {
          atualizado_em: string
          catalogo_lance_minimo: number | null
          catalogo_preco: number | null
          criado_em: string
          descricao: string
          entra: boolean
          exclusivo_me_epp: boolean
          marca_fabricante: string | null
          modelo: string | null
          nivel: string | null
          numero_item: number
          org_id: string
          origem: string
          produto_id: string | null
          proposta_id: string
          quantidade: number | null
          quantidade_ofertada: number | null
          unidade: string | null
          valor_estimado: number | null
          valor_final_minimo: number | null
          valor_unitario: number | null
        }
        Insert: {
          atualizado_em?: string
          catalogo_lance_minimo?: number | null
          catalogo_preco?: number | null
          criado_em?: string
          descricao: string
          entra?: boolean
          exclusivo_me_epp?: boolean
          marca_fabricante?: string | null
          modelo?: string | null
          nivel?: string | null
          numero_item: number
          org_id: string
          origem: string
          produto_id?: string | null
          proposta_id: string
          quantidade?: number | null
          quantidade_ofertada?: number | null
          unidade?: string | null
          valor_estimado?: number | null
          valor_final_minimo?: number | null
          valor_unitario?: number | null
        }
        Update: {
          atualizado_em?: string
          catalogo_lance_minimo?: number | null
          catalogo_preco?: number | null
          criado_em?: string
          descricao?: string
          entra?: boolean
          exclusivo_me_epp?: boolean
          marca_fabricante?: string | null
          modelo?: string | null
          nivel?: string | null
          numero_item?: number
          org_id?: string
          origem?: string
          produto_id?: string | null
          proposta_id?: string
          quantidade?: number | null
          quantidade_ofertada?: number | null
          unidade?: string | null
          valor_estimado?: number | null
          valor_final_minimo?: number | null
          valor_unitario?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "proposta_itens_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposta_itens_produto_id_org_id_fkey"
            columns: ["produto_id", "org_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "proposta_itens_proposta_id_org_id_fkey"
            columns: ["proposta_id", "org_id"]
            isOneToOne: false
            referencedRelation: "propostas"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "proposta_itens_proposta_id_org_id_fkey"
            columns: ["proposta_id", "org_id"]
            isOneToOne: false
            referencedRelation: "propostas_resumo"
            referencedColumns: ["id", "org_id"]
          },
        ]
      }
      proposta_portal_registros: {
        Row: {
          como: string
          criado_em: string
          id: number
          ligacao_id: string | null
          numero_item: number
          org_id: string
          pessoa_nome: string | null
          proposta_id: string
          selo: string
          user_id: string | null
        }
        Insert: {
          como: string
          criado_em?: string
          id?: never
          ligacao_id?: string | null
          numero_item: number
          org_id: string
          pessoa_nome?: string | null
          proposta_id: string
          selo: string
          user_id?: string | null
        }
        Update: {
          como?: string
          criado_em?: string
          id?: never
          ligacao_id?: string | null
          numero_item?: number
          org_id?: string
          pessoa_nome?: string | null
          proposta_id?: string
          selo?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "proposta_portal_registros_ligacao_id_fkey"
            columns: ["ligacao_id"]
            isOneToOne: false
            referencedRelation: "extensao_ligacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposta_portal_registros_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposta_portal_registros_proposta_id_org_id_fkey"
            columns: ["proposta_id", "org_id"]
            isOneToOne: false
            referencedRelation: "propostas"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "proposta_portal_registros_proposta_id_org_id_fkey"
            columns: ["proposta_id", "org_id"]
            isOneToOne: false
            referencedRelation: "propostas_resumo"
            referencedColumns: ["id", "org_id"]
          },
        ]
      }
      propostas: {
        Row: {
          atualizado_em: string
          criado_em: string
          criado_por: string | null
          id: string
          oportunidade_id: string
          org_id: string
          planilha_arquivo: string | null
          planilha_em: string | null
          planilha_por: string | null
          pronta_em: string | null
          pronta_por: string | null
          situacao: string
        }
        Insert: {
          atualizado_em?: string
          criado_em?: string
          criado_por?: string | null
          id?: string
          oportunidade_id: string
          org_id: string
          planilha_arquivo?: string | null
          planilha_em?: string | null
          planilha_por?: string | null
          pronta_em?: string | null
          pronta_por?: string | null
          situacao?: string
        }
        Update: {
          atualizado_em?: string
          criado_em?: string
          criado_por?: string | null
          id?: string
          oportunidade_id?: string
          org_id?: string
          planilha_arquivo?: string | null
          planilha_em?: string | null
          planilha_por?: string | null
          pronta_em?: string | null
          pronta_por?: string | null
          situacao?: string
        }
        Relationships: [
          {
            foreignKeyName: "propostas_oportunidade_id_org_id_fkey"
            columns: ["oportunidade_id", "org_id"]
            isOneToOne: false
            referencedRelation: "monitoramento_situacao"
            referencedColumns: ["oportunidade_id", "org_id"]
          },
          {
            foreignKeyName: "propostas_oportunidade_id_org_id_fkey"
            columns: ["oportunidade_id", "org_id"]
            isOneToOne: false
            referencedRelation: "oportunidades"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "propostas_oportunidade_id_org_id_fkey"
            columns: ["oportunidade_id", "org_id"]
            isOneToOne: false
            referencedRelation: "oportunidades_aprovadas"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "propostas_oportunidade_id_org_id_fkey"
            columns: ["oportunidade_id", "org_id"]
            isOneToOne: false
            referencedRelation: "oportunidades_lista"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "propostas_oportunidade_id_org_id_fkey"
            columns: ["oportunidade_id", "org_id"]
            isOneToOne: false
            referencedRelation: "quadro_cartoes"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "propostas_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      quadro_etapas: {
        Row: {
          atualizado_em: string
          criado_em: string
          id: string
          nome: string
          ordem: number
          org_id: string
        }
        Insert: {
          atualizado_em?: string
          criado_em?: string
          id?: string
          nome: string
          ordem?: number
          org_id: string
        }
        Update: {
          atualizado_em?: string
          criado_em?: string
          id?: string
          nome?: string
          ordem?: number
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quadro_etapas_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      quadro_status: {
        Row: {
          acao_padrao: string | null
          atualizado_em: string
          criado_em: string
          etapa_id: string
          id: string
          inicial: boolean
          nome: string
          ordem: number
          org_id: string
          prazo_dias: number | null
          prazo_tipo: string | null
          resultado: string
        }
        Insert: {
          acao_padrao?: string | null
          atualizado_em?: string
          criado_em?: string
          etapa_id: string
          id?: string
          inicial?: boolean
          nome: string
          ordem?: number
          org_id: string
          prazo_dias?: number | null
          prazo_tipo?: string | null
          resultado?: string
        }
        Update: {
          acao_padrao?: string | null
          atualizado_em?: string
          criado_em?: string
          etapa_id?: string
          id?: string
          inicial?: boolean
          nome?: string
          ordem?: number
          org_id?: string
          prazo_dias?: number | null
          prazo_tipo?: string | null
          resultado?: string
        }
        Relationships: [
          {
            foreignKeyName: "quadro_status_etapa_id_org_id_fkey"
            columns: ["etapa_id", "org_id"]
            isOneToOne: false
            referencedRelation: "quadro_etapas"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "quadro_status_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      segmentos: {
        Row: {
          ativo: boolean
          atualizado_em: string
          criado_em: string
          exclusoes: string[]
          id: string
          nome: string
          ordem: number
          palavras_chave: string[]
          regra_nota: Json | null
          sinonimos: string[]
          slug: string
        }
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          exclusoes?: string[]
          id?: string
          nome: string
          ordem?: number
          palavras_chave?: string[]
          regra_nota?: Json | null
          sinonimos?: string[]
          slug: string
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          exclusoes?: string[]
          id?: string
          nome?: string
          ordem?: number
          palavras_chave?: string[]
          regra_nota?: Json | null
          sinonimos?: string[]
          slug?: string
        }
        Relationships: []
      }
      serpro_consumo: {
        Row: {
          chave_compra: string
          consultas: number
          periodo: string
          primeira_em: string
          ultima_em: string
        }
        Insert: {
          chave_compra: string
          consultas?: number
          periodo: string
          primeira_em?: string
          ultima_em?: string
        }
        Update: {
          chave_compra?: string
          consultas?: number
          periodo?: string
          primeira_em?: string
          ultima_em?: string
        }
        Relationships: []
      }
    }
    Views: {
      chat_alertas_lista: {
        Row: {
          ano: number | null
          categoria: number | null
          compra_id: string | null
          criado_em: string | null
          enviada_em: string | null
          envio_em: string | null
          envio_erro: string | null
          envio_sessao_url: string | null
          envio_situacao: string | null
          evento_detalhes: Json | null
          evento_id: number | null
          evento_tipo: string | null
          id: number | null
          item: string | null
          mensagem_id: number | null
          modalidade_nome: string | null
          motivos: string[] | null
          municipio: string | null
          nivel: string | null
          numero_compra: string | null
          oportunidade_id: string | null
          org_id: string | null
          orgao_razao_social: string | null
          origem: string | null
          palavras: string[] | null
          prazo_em: string | null
          prazo_tipo: string | null
          prazo_trecho: string | null
          quantidade: number | null
          texto: string | null
          tipo_remetente: number | null
          uf: string | null
          visto_em: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_alertas_compra_id_fkey"
            columns: ["compra_id"]
            isOneToOne: false
            referencedRelation: "compras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_alertas_evento_id_fkey"
            columns: ["evento_id"]
            isOneToOne: false
            referencedRelation: "compra_eventos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_alertas_mensagem_id_fkey"
            columns: ["mensagem_id"]
            isOneToOne: false
            referencedRelation: "chat_mensagens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_alertas_org_id_compra_id_fkey"
            columns: ["org_id", "compra_id"]
            isOneToOne: false
            referencedRelation: "monitoramento_situacao"
            referencedColumns: ["org_id", "compra_id"]
          },
          {
            foreignKeyName: "chat_alertas_org_id_compra_id_fkey"
            columns: ["org_id", "compra_id"]
            isOneToOne: false
            referencedRelation: "oportunidades"
            referencedColumns: ["org_id", "compra_id"]
          },
          {
            foreignKeyName: "chat_alertas_org_id_compra_id_fkey"
            columns: ["org_id", "compra_id"]
            isOneToOne: false
            referencedRelation: "oportunidades_aprovadas"
            referencedColumns: ["org_id", "compra_id"]
          },
          {
            foreignKeyName: "chat_alertas_org_id_compra_id_fkey"
            columns: ["org_id", "compra_id"]
            isOneToOne: false
            referencedRelation: "oportunidades_lista"
            referencedColumns: ["org_id", "compra_id"]
          },
          {
            foreignKeyName: "chat_alertas_org_id_compra_id_fkey"
            columns: ["org_id", "compra_id"]
            isOneToOne: false
            referencedRelation: "quadro_cartoes"
            referencedColumns: ["org_id", "compra_id"]
          },
          {
            foreignKeyName: "chat_alertas_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      monitoramento_situacao: {
        Row: {
          ativo: boolean | null
          chave_compra: string | null
          compra_id: string | null
          conferido_em: string | null
          data_disputa: string | null
          erro: string | null
          erros_seguidos: number | null
          mensagens: number | null
          monitorar: string | null
          no_periodo: boolean | null
          oportunidade_id: string | null
          org_id: string | null
          quadro_status_em: string | null
          resultado: string | null
          tentado_em: string | null
          ultima_mensagem_em: string | null
        }
        Relationships: [
          {
            foreignKeyName: "oportunidades_compra_id_fkey"
            columns: ["compra_id"]
            isOneToOne: false
            referencedRelation: "compras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oportunidades_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      oportunidades_aprovadas: {
        Row: {
          compra_id: string | null
          data_disputa: string | null
          decidido_em: string | null
          exemplo: boolean | null
          id: string | null
          itens_a_verificar: number | null
          itens_compativeis: number | null
          modalidade_nome: string | null
          municipio: string | null
          numero_compra: string | null
          objeto: string | null
          org_id: string | null
          orgao_nome: string | null
          resultado_no_quadro: string | null
          situacao_id: number | null
          status: Database["public"]["Enums"]["status_oportunidade"] | null
          uf: string | null
          valor_lance_minimo: number | null
        }
        Relationships: [
          {
            foreignKeyName: "oportunidades_compra_id_fkey"
            columns: ["compra_id"]
            isOneToOne: false
            referencedRelation: "compras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oportunidades_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      oportunidades_lista: {
        Row: {
          alertas: Json | null
          alertas_do_edital: Json | null
          ano: number | null
          compra_id: string | null
          controle_pncp: string | null
          criado_em: string | null
          data_disputa: string | null
          decidido_em: string | null
          exemplo: boolean | null
          id: string | null
          itens_a_verificar: number | null
          itens_compativeis: number | null
          itens_do_segmento: number | null
          itens_por_segmento: Json | null
          link_sistema_origem: string | null
          modalidade_nome: string | null
          motivo_descarte: string | null
          municipio: string | null
          nota: number | null
          nota_faixa: string | null
          nota_ordem: number | null
          numero_compra: string | null
          objeto: string | null
          org_id: string | null
          orgao_cnpj: string | null
          orgao_nome: string | null
          prioridade: number | null
          publicado_por: string | null
          score: number | null
          segmento_ids: string[] | null
          sequencial: number | null
          situacao_id: number | null
          status: Database["public"]["Enums"]["status_oportunidade"] | null
          total_itens: number | null
          triada_em: string | null
          uf: string | null
          valor_estimado: number | null
          valor_total_estimado: number | null
        }
        Relationships: [
          {
            foreignKeyName: "compras_orgao_cnpj_fkey"
            columns: ["orgao_cnpj"]
            isOneToOne: false
            referencedRelation: "orgaos"
            referencedColumns: ["cnpj"]
          },
          {
            foreignKeyName: "oportunidades_compra_id_fkey"
            columns: ["compra_id"]
            isOneToOne: false
            referencedRelation: "compras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oportunidades_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      proposta_no_portal: {
        Row: {
          como: string | null
          criado_em: string | null
          numero_item: number | null
          org_id: string | null
          pessoa_nome: string | null
          proposta_id: string | null
          situacao: string | null
        }
        Relationships: [
          {
            foreignKeyName: "proposta_portal_registros_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposta_portal_registros_proposta_id_org_id_fkey"
            columns: ["proposta_id", "org_id"]
            isOneToOne: false
            referencedRelation: "propostas"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "proposta_portal_registros_proposta_id_org_id_fkey"
            columns: ["proposta_id", "org_id"]
            isOneToOne: false
            referencedRelation: "propostas_resumo"
            referencedColumns: ["id", "org_id"]
          },
        ]
      }
      propostas_resumo: {
        Row: {
          atualizado_em: string | null
          id: string | null
          itens: number | null
          itens_que_entram: number | null
          oportunidade_id: string | null
          org_id: string | null
          pronta_em: string | null
          situacao: string | null
          valor_total: number | null
        }
        Relationships: [
          {
            foreignKeyName: "propostas_oportunidade_id_org_id_fkey"
            columns: ["oportunidade_id", "org_id"]
            isOneToOne: false
            referencedRelation: "monitoramento_situacao"
            referencedColumns: ["oportunidade_id", "org_id"]
          },
          {
            foreignKeyName: "propostas_oportunidade_id_org_id_fkey"
            columns: ["oportunidade_id", "org_id"]
            isOneToOne: false
            referencedRelation: "oportunidades"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "propostas_oportunidade_id_org_id_fkey"
            columns: ["oportunidade_id", "org_id"]
            isOneToOne: false
            referencedRelation: "oportunidades_aprovadas"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "propostas_oportunidade_id_org_id_fkey"
            columns: ["oportunidade_id", "org_id"]
            isOneToOne: false
            referencedRelation: "oportunidades_lista"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "propostas_oportunidade_id_org_id_fkey"
            columns: ["oportunidade_id", "org_id"]
            isOneToOne: false
            referencedRelation: "quadro_cartoes"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "propostas_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      quadro_cartoes: {
        Row: {
          acao_padrao: string | null
          ano: number | null
          ata_assinatura: string | null
          ata_renovacao: string | null
          ata_vigencia: string | null
          compra_id: string | null
          controle_pncp: string | null
          data_disputa: string | null
          etapa_id: string | null
          exemplo: boolean | null
          id: string | null
          itens_a_verificar: number | null
          itens_compativeis: number | null
          link_sistema_origem: string | null
          modalidade_nome: string | null
          municipio: string | null
          numero_compra: string | null
          objeto: string | null
          observacoes: string | null
          org_id: string | null
          orgao_cnpj: string | null
          orgao_nome: string | null
          prazo_acao: string | null
          processo: string | null
          proxima_acao: string | null
          responsavel_id: string | null
          responsavel_nome: string | null
          resultado: string | null
          sequencial: number | null
          situacao: Database["public"]["Enums"]["status_oportunidade"] | null
          situacao_id: number | null
          status_id: string | null
          status_nome: string | null
          uf: string | null
          unidade_codigo: string | null
          unidade_nome: string | null
          valor_ganho: number | null
        }
        Relationships: [
          {
            foreignKeyName: "compras_orgao_cnpj_fkey"
            columns: ["orgao_cnpj"]
            isOneToOne: false
            referencedRelation: "orgaos"
            referencedColumns: ["cnpj"]
          },
          {
            foreignKeyName: "oportunidades_compra_id_fkey"
            columns: ["compra_id"]
            isOneToOne: false
            referencedRelation: "compras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oportunidades_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oportunidades_quadro_status_fkey"
            columns: ["status_id", "org_id"]
            isOneToOne: false
            referencedRelation: "quadro_status"
            referencedColumns: ["id", "org_id"]
          },
          {
            foreignKeyName: "oportunidades_responsavel_fkey"
            columns: ["org_id", "responsavel_id"]
            isOneToOne: false
            referencedRelation: "membros"
            referencedColumns: ["org_id", "user_id"]
          },
        ]
      }
      quadro_status_uso: {
        Row: {
          cartoes: number | null
          org_id: string | null
          status_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "oportunidades_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oportunidades_quadro_status_fkey"
            columns: ["status_id", "org_id"]
            isOneToOne: false
            referencedRelation: "quadro_status"
            referencedColumns: ["id", "org_id"]
          },
        ]
      }
    }
    Functions: {
      aceitar_convite: { Args: { p_convite: string }; Returns: string }
      admin_monitoramento_ligar: { Args: { p_ligado: boolean }; Returns: Json }
      admin_monitoramento_limite: {
        Args: { p_limite: number; p_org: string }
        Returns: Json
      }
      alertas_marcar_vistos: { Args: { p_ids?: number[] }; Returns: number }
      buscar_licitacoes: {
        Args: {
          p_ate?: string
          p_de?: string
          p_deslocamento?: number
          p_limite?: number
          p_modalidades?: number[]
          p_org: string
          p_segmentos?: string[]
          p_situacoes?: number[]
          p_so_catalogo?: boolean
          p_termo?: string
          p_ufs?: string[]
        }
        Returns: Json
      }
      claude_envios_gravar: { Args: { p_resultados: Json }; Returns: Json }
      claude_envios_pendentes: {
        Args: { p_maximo?: number; p_passe: string }
        Returns: Json
      }
      claude_tarefa_remover: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      claude_tarefa_salvar: {
        Args: { p_chave?: string; p_endereco: string; p_ligado?: boolean }
        Returns: undefined
      }
      claude_teste_pedir: { Args: Record<PropertyKey, never>; Returns: number }
      coletor_editais_pendentes: {
        Args: {
          p_limite?: number
          p_termos_assinatura?: string
          p_versao: number
        }
        Returns: Json
      }
      coletor_eventos_alertar: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      coletor_eventos_gravar: {
        Args: { p_compra: string; p_dados: Json }
        Returns: Json
      }
      coletor_eventos_pendentes: { Args: { p_limite?: number }; Returns: Json }
      coletor_gravar_compra: {
        Args: { p_arquivos?: Json; p_compra: Json; p_itens?: Json }
        Returns: Json
      }
      coletor_gravar_edital: {
        Args: {
          p_alertas: Json
          p_arquivos_lidos: number
          p_arquivos_total: number
          p_assinatura: string
          p_compra: string
          p_erro?: string
          p_status: string
          p_termos?: string[]
          p_termos_assinatura?: string
          p_trechos: Json
          p_versao: number
        }
        Returns: undefined
      }
      coletor_gravar_publicador: {
        Args: { p_compra: string; p_nome: string }
        Returns: undefined
      }
      coletor_itens_guardados: { Args: { p_controle: string }; Returns: Json }
      coletor_marcar_excluida: { Args: { p_controle: string }; Returns: boolean }
      coletor_publicadores_pendentes: {
        Args: { p_limite?: number }
        Returns: Json
      }
      coletor_reclassificar_compra: {
        Args: {
          p_controle: string
          p_itens: Json
          p_segmento_ids: string[]
          p_versao: string
        }
        Returns: Json
      }
      coletor_remover_itens_antigos: {
        Args: { p_dias?: number; p_limite?: number }
        Returns: Json
      }
      criar_organizacao: {
        Args: {
          p_cnpj: string
          p_porte: Database["public"]["Enums"]["porte_empresa"]
          p_razao_social: string
        }
        Returns: string
      }
      decidir_oportunidade: {
        Args: {
          p_motivo?: string
          p_oportunidade: string
          p_status: Database["public"]["Enums"]["status_oportunidade"]
        }
        Returns: Database["public"]["Enums"]["status_oportunidade"]
      }
      definir_segmentos_organizacao: {
        Args: { p_org: string; p_segmentos: string[] }
        Returns: undefined
      }
      excluir_conta: { Args: { p_confirmacao: string }; Returns: string }
      extensao_desligar: { Args: { p_ligacao: string }; Returns: undefined }
      extensao_desligar_pela_chave: { Args: { p_chave: string }; Returns: Json }
      extensao_gerar_codigo: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      extensao_ligar: {
        Args: { p_codigo: string; p_nome: string; p_versao?: string }
        Returns: Json
      }
      extensao_proposta: {
        Args: { p_chave: string; p_codigo_compra: string; p_versao?: string }
        Returns: Json
      }
      extensao_registrar: {
        Args: {
          p_chave: string
          p_codigo_compra: string
          p_itens: Json
          p_versao?: string
        }
        Returns: Json
      }
      importar_produtos: {
        Args: {
          p_linhas: Json
          p_manter?: string[]
          p_modo: string
          p_org: string
        }
        Returns: Json
      }
      integracao_conectar: {
        Args: { p_conta: string; p_credenciais: string; p_escopos: string[]; p_org: string; p_provedor: string }
        Returns: string
      }
      integracao_configurar: {
        Args: {
          p_agenda_ativa: boolean
          p_agenda_id: string
          p_automatico: boolean
          p_drive_ativo: boolean
          p_org: string
          p_pasta_raiz_nome: string
          p_provedor: string
        }
        Returns: undefined
      }
      integracao_desconectar: { Args: { p_org: string; p_provedor: string }; Returns: boolean }
      meus_convites: {
        Args: never
        Returns: {
          convite_id: string
          criado_em: string
          organizacao: string
        }[]
      }
      monitoramento_alertas_gravar: {
        Args: { p_classificadas: Json }
        Returns: Json
      }
      monitoramento_alertas_pendentes: {
        Args: { p_maximo?: number }
        Returns: Json
      }
      monitoramento_definir: {
        Args: { p_modo: string; p_oportunidade: string }
        Returns: Json
      }
      monitoramento_rodada_gravar: {
        Args: { p_resultados: Json }
        Returns: Json
      }
      monitoramento_rodada_iniciar: {
        Args: { p_maximo?: number; p_passe: string }
        Returns: Json
      }
      proposta_adicionar_itens: {
        Args: {
          p_numeros: number[]
          p_padrao_do_grupo?: boolean
          p_produto?: string
          p_proposta: string
        }
        Returns: number
      }
      proposta_atualizar_pelo_edital: {
        Args: { p_numero: number; p_proposta: string }
        Returns: undefined
      }
      proposta_declaracoes_salvar: {
        Args: {
          p_aceitar_termo: boolean
          p_equidade: boolean
          p_integridade: boolean
          p_termo_versao: string
        }
        Returns: undefined
      }
      proposta_importar: {
        Args: { p_arquivo?: string; p_itens: Json; p_oportunidade: string }
        Returns: Json
      }
      proposta_item_selo: {
        Args: {
          p_marca: string
          p_modelo: string
          p_quantidade: number
          p_valor: number
        }
        Returns: string
      }
      proposta_marcar: {
        Args: { p_pronta: boolean; p_proposta: string }
        Returns: Json
      }
      proposta_preparar: { Args: { p_oportunidade: string }; Returns: string }
      proposta_remover_item: {
        Args: { p_numero: number; p_proposta: string }
        Returns: undefined
      }
      proposta_salvar_item: {
        Args: { p_campos: Json; p_numero: number; p_proposta: string }
        Returns: Json
      }
      quadro_atualizar_cartao: {
        Args: { p_campos: Json; p_oportunidade: string }
        Returns: Json
      }
      quadro_excluir_etapa: {
        Args: { p_destino?: string; p_etapa: string }
        Returns: undefined
      }
      quadro_excluir_status: {
        Args: { p_destino?: string; p_status: string }
        Returns: undefined
      }
      quadro_mover: {
        Args: { p_oportunidade: string; p_restaurar?: Json; p_status: string }
        Returns: Json
      }
      quadro_ordenar_etapas: {
        Args: { p_ids: string[]; p_org: string }
        Returns: undefined
      }
      quadro_ordenar_status: {
        Args: { p_etapa: string; p_ids: string[] }
        Returns: undefined
      }
      quadro_salvar_etapa: {
        Args: { p_id: string | null; p_nome: string; p_org: string }
        Returns: string
      }
      quadro_salvar_status: {
        Args: {
          p_acao_padrao: string | null
          p_etapa: string
          p_id: string | null
          p_inicial: boolean
          p_nome: string
          p_org: string
          p_prazo_dias: number | null
          p_prazo_tipo: string | null
          p_resultado: string
        }
        Returns: string
      }
      triagem_gravar: {
        Args: {
          p_config_em: string
          p_marca_ate: string
          p_org: string
          p_resultados: Json
        }
        Returns: Json
      }
      triagem_lote: {
        Args: {
          p_max_compras?: number
          p_max_itens?: number
          p_motor: number
          p_org: string
        }
        Returns: Json
      }
      triagem_situacao: {
        Args: { p_motor: number; p_org: string }
        Returns: Json
      }
    }
    Enums: {
      papel_membro: "dono" | "membro"
      porte_empresa: "me_epp" | "demais"
      status_oportunidade:
        | "nova"
        | "aprovada"
        | "descartada"
        | "ganha"
        | "perdida"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      papel_membro: ["dono", "membro"],
      porte_empresa: ["me_epp", "demais"],
      status_oportunidade: [
        "nova",
        "aprovada",
        "descartada",
        "ganha",
        "perdida",
      ],
    },
  },
} as const
