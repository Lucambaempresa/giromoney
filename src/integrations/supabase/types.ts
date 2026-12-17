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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      agt_config: {
        Row: {
          actividade_comercial: string | null
          alvara_comercial: string | null
          auto_send_invoice: boolean | null
          certificate_number: string | null
          certificate_status: string | null
          certificate_valid_until: string | null
          cidade: string | null
          created_at: string
          declaracao_conformidade_reference: string | null
          default_send_channel:
            | Database["public"]["Enums"]["send_channel"]
            | null
          email: string | null
          endereco_empresa: string | null
          id: string
          invoice_language: string | null
          logo_url: string | null
          memoria_descritiva_reference: string | null
          modelo_8_reference: string | null
          morada: string | null
          nif_produtor: string | null
          nome_empresa: string | null
          product_company_tax_id: string | null
          provincia: string | null
          public_key: string | null
          software_certificate_number: string | null
          software_validation_number: string | null
          telefone: string | null
          updated_at: string
          user_id: string
          website: string | null
        }
        Insert: {
          actividade_comercial?: string | null
          alvara_comercial?: string | null
          auto_send_invoice?: boolean | null
          certificate_number?: string | null
          certificate_status?: string | null
          certificate_valid_until?: string | null
          cidade?: string | null
          created_at?: string
          declaracao_conformidade_reference?: string | null
          default_send_channel?:
            | Database["public"]["Enums"]["send_channel"]
            | null
          email?: string | null
          endereco_empresa?: string | null
          id?: string
          invoice_language?: string | null
          logo_url?: string | null
          memoria_descritiva_reference?: string | null
          modelo_8_reference?: string | null
          morada?: string | null
          nif_produtor?: string | null
          nome_empresa?: string | null
          product_company_tax_id?: string | null
          provincia?: string | null
          public_key?: string | null
          software_certificate_number?: string | null
          software_validation_number?: string | null
          telefone?: string | null
          updated_at?: string
          user_id: string
          website?: string | null
        }
        Update: {
          actividade_comercial?: string | null
          alvara_comercial?: string | null
          auto_send_invoice?: boolean | null
          certificate_number?: string | null
          certificate_status?: string | null
          certificate_valid_until?: string | null
          cidade?: string | null
          created_at?: string
          declaracao_conformidade_reference?: string | null
          default_send_channel?:
            | Database["public"]["Enums"]["send_channel"]
            | null
          email?: string | null
          endereco_empresa?: string | null
          id?: string
          invoice_language?: string | null
          logo_url?: string | null
          memoria_descritiva_reference?: string | null
          modelo_8_reference?: string | null
          morada?: string | null
          nif_produtor?: string | null
          nome_empresa?: string | null
          product_company_tax_id?: string | null
          provincia?: string | null
          public_key?: string | null
          software_certificate_number?: string | null
          software_validation_number?: string | null
          telefone?: string | null
          updated_at?: string
          user_id?: string
          website?: string | null
        }
        Relationships: []
      }
      api_keys: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          key_hash: string
          key_prefix: string
          last_used_at: string | null
          name: string
          revoked_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          key_hash: string
          key_prefix: string
          last_used_at?: string | null
          name: string
          revoked_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          key_hash?: string
          key_prefix?: string
          last_used_at?: string | null
          name?: string
          revoked_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      api_usage_logs: {
        Row: {
          api_key_id: string | null
          created_at: string
          endpoint: string
          id: string
          ip: string | null
          latency_ms: number | null
          method: string
          status: number
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          api_key_id?: string | null
          created_at?: string
          endpoint: string
          id?: string
          ip?: string | null
          latency_ms?: number | null
          method: string
          status: number
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          api_key_id?: string | null
          created_at?: string
          endpoint?: string
          id?: string
          ip?: string | null
          latency_ms?: number | null
          method?: string
          status?: number
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "api_usage_logs_api_key_id_fkey"
            columns: ["api_key_id"]
            isOneToOne: false
            referencedRelation: "api_keys"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          created_at: string
          entity_id: string | null
          entity_type: string
          id: string
          ip_address: string | null
          new_data: Json | null
          old_data: Json | null
          user_agent: string | null
          user_id: string
        }
        Insert: {
          action: string
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
          ip_address?: string | null
          new_data?: Json | null
          old_data?: Json | null
          user_agent?: string | null
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          ip_address?: string | null
          new_data?: Json | null
          old_data?: Json | null
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      bancos_parceiros: {
        Row: {
          ativo: boolean
          contacto_analista: string | null
          created_at: string
          email_analista: string | null
          id: string
          licenca_bna: string | null
          licenca_verificada: boolean
          logo_url: string | null
          nome: string
          owner_user_id: string | null
          sigla: string | null
          tipo: string
          updated_at: string
        }
        Insert: {
          ativo?: boolean
          contacto_analista?: string | null
          created_at?: string
          email_analista?: string | null
          id?: string
          licenca_bna?: string | null
          licenca_verificada?: boolean
          logo_url?: string | null
          nome: string
          owner_user_id?: string | null
          sigla?: string | null
          tipo?: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          contacto_analista?: string | null
          created_at?: string
          email_analista?: string | null
          id?: string
          licenca_bna?: string | null
          licenca_verificada?: boolean
          logo_url?: string | null
          nome?: string
          owner_user_id?: string | null
          sigla?: string | null
          tipo?: string
          updated_at?: string
        }
        Relationships: []
      }
      bank_credit_requirements: {
        Row: {
          bank_id: string
          created_at: string
          description: string
          id: string
          is_active: boolean
          required: boolean
          sort_order: number
          template_content: string
          title: string
          updated_at: string
        }
        Insert: {
          bank_id: string
          created_at?: string
          description?: string
          id?: string
          is_active?: boolean
          required?: boolean
          sort_order?: number
          template_content?: string
          title: string
          updated_at?: string
        }
        Update: {
          bank_id?: string
          created_at?: string
          description?: string
          id?: string
          is_active?: boolean
          required?: boolean
          sort_order?: number
          template_content?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bank_credit_requirements_bank_id_fkey"
            columns: ["bank_id"]
            isOneToOne: false
            referencedRelation: "bancos_parceiros"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_reconciliations: {
        Row: {
          bank_amount: number
          bank_reference: string | null
          created_at: string
          fatura_id: string | null
          id: string
          invoice_amount: number
          matched_at: string | null
          notes: string | null
          status: string
          transaction_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          bank_amount?: number
          bank_reference?: string | null
          created_at?: string
          fatura_id?: string | null
          id?: string
          invoice_amount?: number
          matched_at?: string | null
          notes?: string | null
          status?: string
          transaction_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          bank_amount?: number
          bank_reference?: string | null
          created_at?: string
          fatura_id?: string | null
          id?: string
          invoice_amount?: number
          matched_at?: string | null
          notes?: string | null
          status?: string
          transaction_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bank_reconciliations_fatura_id_fkey"
            columns: ["fatura_id"]
            isOneToOne: false
            referencedRelation: "faturas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_reconciliations_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_settings: {
        Row: {
          aviso_quinta: string
          dia_cobranca: string
          dia1_acao: string
          dia3_acao: string
          dia7_acao: string
          hora_fecho: string
          id: string
          lembrete_sexta: string
          taxa_mora: number
          taxa_normal: number
          updated_at: string
        }
        Insert: {
          aviso_quinta?: string
          dia_cobranca?: string
          dia1_acao?: string
          dia3_acao?: string
          dia7_acao?: string
          hora_fecho?: string
          id?: string
          lembrete_sexta?: string
          taxa_mora?: number
          taxa_normal?: number
          updated_at?: string
        }
        Update: {
          aviso_quinta?: string
          dia_cobranca?: string
          dia1_acao?: string
          dia3_acao?: string
          dia7_acao?: string
          hora_fecho?: string
          id?: string
          lembrete_sexta?: string
          taxa_mora?: number
          taxa_normal?: number
          updated_at?: string
        }
        Relationships: []
      }
      buyer_expense_records: {
        Row: {
          barcode: string | null
          buyer_user_id: string
          categoria: string | null
          created_at: string
          faktura_merchant_user_id: string | null
          id: string
          is_faktura_merchant: boolean
          marca: string | null
          merchant_name: string | null
          notes: string | null
          preco: number
          produto_nome: string
          quantidade: number
          total: number
        }
        Insert: {
          barcode?: string | null
          buyer_user_id: string
          categoria?: string | null
          created_at?: string
          faktura_merchant_user_id?: string | null
          id?: string
          is_faktura_merchant?: boolean
          marca?: string | null
          merchant_name?: string | null
          notes?: string | null
          preco?: number
          produto_nome: string
          quantidade?: number
          total?: number
        }
        Update: {
          barcode?: string | null
          buyer_user_id?: string
          categoria?: string | null
          created_at?: string
          faktura_merchant_user_id?: string | null
          id?: string
          is_faktura_merchant?: boolean
          marca?: string | null
          merchant_name?: string | null
          notes?: string | null
          preco?: number
          produto_nome?: string
          quantidade?: number
          total?: number
        }
        Relationships: []
      }
      buyer_purchases: {
        Row: {
          buyer_user_id: string
          created_at: string
          descricao: string | null
          fatura_id: string | null
          id: string
          pontos_ganhos: number
          valor: number
          vendor_name: string | null
        }
        Insert: {
          buyer_user_id: string
          created_at?: string
          descricao?: string | null
          fatura_id?: string | null
          id?: string
          pontos_ganhos?: number
          valor?: number
          vendor_name?: string | null
        }
        Update: {
          buyer_user_id?: string
          created_at?: string
          descricao?: string | null
          fatura_id?: string | null
          id?: string
          pontos_ganhos?: number
          valor?: number
          vendor_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "buyer_purchases_fatura_id_fkey"
            columns: ["fatura_id"]
            isOneToOne: false
            referencedRelation: "faturas"
            referencedColumns: ["id"]
          },
        ]
      }
      buyer_wallets: {
        Row: {
          created_at: string
          faktura_id: string
          id: string
          pontos: number
          saldo: number
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          faktura_id: string
          id?: string
          pontos?: number
          saldo?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          faktura_id?: string
          id?: string
          pontos?: number
          saldo?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      clientes: {
        Row: {
          created_at: string
          email: string | null
          endereco: string
          id: string
          nif: string | null
          nome: string
          telefone: string | null
          tipo: string
          updated_at: string
          user_id: string
          whatsapp_consent: boolean
          whatsapp_enabled: boolean
        }
        Insert: {
          created_at?: string
          email?: string | null
          endereco: string
          id?: string
          nif?: string | null
          nome: string
          telefone?: string | null
          tipo: string
          updated_at?: string
          user_id: string
          whatsapp_consent?: boolean
          whatsapp_enabled?: boolean
        }
        Update: {
          created_at?: string
          email?: string | null
          endereco?: string
          id?: string
          nif?: string | null
          nome?: string
          telefone?: string | null
          tipo?: string
          updated_at?: string
          user_id?: string
          whatsapp_consent?: boolean
          whatsapp_enabled?: boolean
        }
        Relationships: []
      }
      credit_movements: {
        Row: {
          amount: number
          created_at: string
          id: string
          performed_by: string | null
          reason: string | null
          type: string
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          performed_by?: string | null
          reason?: string | null
          type: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          performed_by?: string | null
          reason?: string | null
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      credit_settings: {
        Row: {
          custo_mora_por_fatura: number
          custo_por_fatura: number
          faturas_gratis_challenge: number
          id: string
          updated_at: string
        }
        Insert: {
          custo_mora_por_fatura?: number
          custo_por_fatura?: number
          faturas_gratis_challenge?: number
          id?: string
          updated_at?: string
        }
        Update: {
          custo_mora_por_fatura?: number
          custo_por_fatura?: number
          faturas_gratis_challenge?: number
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      credito_decisoes: {
        Row: {
          banco_id: string | null
          created_at: string
          decidido_por: string
          decisao: string
          id: string
          observacoes: string | null
          pedido_id: string
          prazo_meses: number | null
          taxa_juro: number | null
          taxa_juro_periodo: string | null
          valor_aprovado: number | null
        }
        Insert: {
          banco_id?: string | null
          created_at?: string
          decidido_por: string
          decisao: string
          id?: string
          observacoes?: string | null
          pedido_id: string
          prazo_meses?: number | null
          taxa_juro?: number | null
          taxa_juro_periodo?: string | null
          valor_aprovado?: number | null
        }
        Update: {
          banco_id?: string | null
          created_at?: string
          decidido_por?: string
          decisao?: string
          id?: string
          observacoes?: string | null
          pedido_id?: string
          prazo_meses?: number | null
          taxa_juro?: number | null
          taxa_juro_periodo?: string | null
          valor_aprovado?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "credito_decisoes_banco_id_fkey"
            columns: ["banco_id"]
            isOneToOne: false
            referencedRelation: "bancos_parceiros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credito_decisoes_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos_credito"
            referencedColumns: ["id"]
          },
        ]
      }
      desembolsos: {
        Row: {
          banco_destino: string | null
          banco_id: string | null
          beneficiario_user_id: string
          created_at: string
          decisao_id: string | null
          estado: string
          iban_destino: string | null
          id: string
          pago_em: string | null
          pedido_id: string
          referencia: string | null
          updated_at: string
          valor: number
        }
        Insert: {
          banco_destino?: string | null
          banco_id?: string | null
          beneficiario_user_id: string
          created_at?: string
          decisao_id?: string | null
          estado?: string
          iban_destino?: string | null
          id?: string
          pago_em?: string | null
          pedido_id: string
          referencia?: string | null
          updated_at?: string
          valor: number
        }
        Update: {
          banco_destino?: string | null
          banco_id?: string | null
          beneficiario_user_id?: string
          created_at?: string
          decisao_id?: string | null
          estado?: string
          iban_destino?: string | null
          id?: string
          pago_em?: string | null
          pedido_id?: string
          referencia?: string | null
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "desembolsos_banco_id_fkey"
            columns: ["banco_id"]
            isOneToOne: false
            referencedRelation: "bancos_parceiros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "desembolsos_decisao_id_fkey"
            columns: ["decisao_id"]
            isOneToOne: false
            referencedRelation: "credito_decisoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "desembolsos_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos_credito"
            referencedColumns: ["id"]
          },
        ]
      }
      reembolso_parcelas: {
        Row: {
          created_at: string
          data_vencimento: string
          desembolso_id: string
          estado: string
          id: string
          numero_parcela: number
          valor_capital: number
          valor_juros: number
          valor_total: number
        }
        Insert: {
          created_at?: string
          data_vencimento: string
          desembolso_id: string
          estado?: string
          id?: string
          numero_parcela: number
          valor_capital: number
          valor_juros: number
          valor_total: number
        }
        Update: {
          created_at?: string
          data_vencimento?: string
          desembolso_id?: string
          estado?: string
          id?: string
          numero_parcela?: number
          valor_capital?: number
          valor_juros?: number
          valor_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "reembolso_parcelas_desembolso_id_fkey"
            columns: ["desembolso_id"]
            isOneToOne: false
            referencedRelation: "desembolsos"
            referencedColumns: ["id"]
          },
        ]
      }
      reembolso_pagamentos: {
        Row: {
          comprovativo_path: string
          estado: string
          id: string
          notas_financiador: string | null
          notas_tomador: string | null
          parcela_id: string
          submetido_em: string
          submetido_por: string
          validado_em: string | null
          validado_por: string | null
          valor: number
        }
        Insert: {
          comprovativo_path: string
          estado?: string
          id?: string
          notas_financiador?: string | null
          notas_tomador?: string | null
          parcela_id: string
          submetido_em?: string
          submetido_por: string
          validado_em?: string | null
          validado_por?: string | null
          valor: number
        }
        Update: {
          comprovativo_path?: string
          estado?: string
          id?: string
          notas_financiador?: string | null
          notas_tomador?: string | null
          parcela_id?: string
          submetido_em?: string
          submetido_por?: string
          validado_em?: string | null
          validado_por?: string | null
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "reembolso_pagamentos_parcela_id_fkey"
            columns: ["parcela_id"]
            isOneToOne: false
            referencedRelation: "reembolso_parcelas"
            referencedColumns: ["id"]
          },
        ]
      }
      document_signatures: {
        Row: {
          certificate_number: string | null
          document_hash: string
          fatura_id: string
          id: string
          signature_algorithm: string | null
          signature_hash: string
          signed_at: string
        }
        Insert: {
          certificate_number?: string | null
          document_hash: string
          fatura_id: string
          id?: string
          signature_algorithm?: string | null
          signature_hash: string
          signed_at?: string
        }
        Update: {
          certificate_number?: string | null
          document_hash?: string
          fatura_id?: string
          id?: string
          signature_algorithm?: string | null
          signature_hash?: string
          signed_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_signatures_fatura_id_fkey"
            columns: ["fatura_id"]
            isOneToOne: true
            referencedRelation: "faturas"
            referencedColumns: ["id"]
          },
        ]
      }
      documentos_adicionais: {
        Row: {
          created_at: string
          empresa_id: string | null
          file_name: string
          file_path: string
          file_size: number | null
          id: string
          mime_type: string | null
          notas: string | null
          pedido_id: string | null
          tipo: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          empresa_id?: string | null
          file_name: string
          file_path: string
          file_size?: number | null
          id?: string
          mime_type?: string | null
          notas?: string | null
          pedido_id?: string | null
          tipo: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          empresa_id?: string | null
          file_name?: string
          file_path?: string
          file_size?: number | null
          id?: string
          mime_type?: string | null
          notas?: string | null
          pedido_id?: string | null
          tipo?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "documentos_adicionais_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_adicionais_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos_credito"
            referencedColumns: ["id"]
          },
        ]
      }
      communication_campaign_contacts: {
        Row: {
          campaign_id: string
          contact_id: string
          created_at: string
        }
        Insert: {
          campaign_id: string
          contact_id: string
          created_at?: string
        }
        Update: {
          campaign_id?: string
          contact_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "communication_campaign_contacts_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "communication_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "communication_campaign_contacts_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "communication_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      communication_campaigns: {
        Row: {
          body: string
          channel: "sms" | "whatsapp"
          created_at: string
          created_by: string
          id: string
          name: string
          status: "draft"
          template_id: string | null
          updated_at: string
        }
        Insert: {
          body: string
          channel: "sms" | "whatsapp"
          created_at?: string
          created_by: string
          id?: string
          name: string
          status?: "draft"
          template_id?: string | null
          updated_at?: string
        }
        Update: {
          body?: string
          channel?: "sms" | "whatsapp"
          created_at?: string
          created_by?: string
          id?: string
          name?: string
          status?: "draft"
          template_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "communication_campaigns_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "communication_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      communication_contacts: {
        Row: {
          channels: ("sms" | "whatsapp")[]
          consent_revoked_at: string | null
          consent_source: string | null
          consented_at: string | null
          created_at: string
          created_by: string
          id: string
          marketing_opt_in: boolean
          name: string
          phone: string
          tags: string[]
          updated_at: string
        }
        Insert: {
          channels?: ("sms" | "whatsapp")[]
          consent_revoked_at?: string | null
          consent_source?: string | null
          consented_at?: string | null
          created_at?: string
          created_by: string
          id?: string
          marketing_opt_in?: boolean
          name: string
          phone: string
          tags?: string[]
          updated_at?: string
        }
        Update: {
          channels?: ("sms" | "whatsapp")[]
          consent_revoked_at?: string | null
          consent_source?: string | null
          consented_at?: string | null
          created_at?: string
          created_by?: string
          id?: string
          marketing_opt_in?: boolean
          name?: string
          phone?: string
          tags?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      communication_templates: {
        Row: {
          body: string
          channel: "sms" | "whatsapp"
          created_at: string
          created_by: string
          id: string
          name: string
          purpose: "marketing" | "transactional"
          updated_at: string
        }
        Insert: {
          body: string
          channel: "sms" | "whatsapp"
          created_at?: string
          created_by: string
          id?: string
          name: string
          purpose: "marketing" | "transactional"
          updated_at?: string
        }
        Update: {
          body?: string
          channel?: "sms" | "whatsapp"
          created_at?: string
          created_by?: string
          id?: string
          name?: string
          purpose?: "marketing" | "transactional"
          updated_at?: string
        }
        Relationships: []
      }
      consent_events: {
        Row: {
          accepted_at: string
          bank_id: string | null
          consent_type: string
          created_at: string
          document_version: string
          granted: boolean
          id: string
          ip_address: string | null
          request_id: string | null
          user_agent: string | null
          user_id: string
        }
        Insert: {
          accepted_at?: string
          bank_id?: string | null
          consent_type: string
          created_at?: string
          document_version: string
          granted: boolean
          id?: string
          ip_address?: string | null
          request_id?: string | null
          user_agent?: string | null
          user_id: string
        }
        Update: {
          accepted_at?: string
          bank_id?: string | null
          consent_type?: string
          created_at?: string
          document_version?: string
          granted?: boolean
          id?: string
          ip_address?: string | null
          request_id?: string | null
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      empresa_membros: {
        Row: {
          accepted_at: string | null
          created_at: string
          created_by: string
          empresa_user_id: string
          id: string
          invite_token: string | null
          invited_at: string
          membro_email: string
          membro_nome: string | null
          membro_user_id: string | null
          role: Database["public"]["Enums"]["empresa_role"]
          status: string
          updated_at: string
        }
        Insert: {
          accepted_at?: string | null
          created_at?: string
          created_by: string
          empresa_user_id: string
          id?: string
          invite_token?: string | null
          invited_at?: string
          membro_email: string
          membro_nome?: string | null
          membro_user_id?: string | null
          role?: Database["public"]["Enums"]["empresa_role"]
          status?: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          created_by?: string
          empresa_user_id?: string
          id?: string
          invite_token?: string | null
          invited_at?: string
          membro_email?: string
          membro_nome?: string | null
          membro_user_id?: string | null
          role?: Database["public"]["Enums"]["empresa_role"]
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      empresas: {
        Row: {
          banco: string | null
          created_at: string
          email: string | null
          endereco: string | null
          iban: string | null
          id: string
          nif: string
          nome: string
          software_cert_number: string | null
          software_certificado: string | null
          telefone: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          banco?: string | null
          created_at?: string
          email?: string | null
          endereco?: string | null
          iban?: string | null
          id?: string
          nif: string
          nome: string
          software_cert_number?: string | null
          software_certificado?: string | null
          telefone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          banco?: string | null
          created_at?: string
          email?: string | null
          endereco?: string | null
          iban?: string | null
          id?: string
          nif?: string
          nome?: string
          software_cert_number?: string | null
          software_certificado?: string | null
          telefone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      faturas: {
        Row: {
          assinatura_digital: string | null
          buyer_faktura_id: string | null
          buyer_user_id: string | null
          certificate_number: string | null
          cliente_id: string
          created_at: string
          data_emissao: string
          data_pagamento: string | null
          data_vencimento: string
          desconto_global: number | null
          desconto_global_valor: number | null
          estado: string
          guia_data_transporte: string | null
          guia_matricula_viatura: string | null
          guia_morada_carga: string | null
          guia_morada_descarga: string | null
          hash_anterior: string | null
          hash_doc: string | null
          hash_extracto: string | null
          id: string
          incluir_saft: boolean | null
          is_locked: boolean | null
          metodo_pagamento: string | null
          moeda: string | null
          numero: string
          observacoes: string | null
          order_reference_id: string | null
          order_reference_numero: string | null
          periodo_contabilistico: string | null
          periodo_global_fim: string | null
          periodo_global_inicio: string | null
          qr_code: string | null
          referencia_pagamento: string | null
          serie: string
          signature_hash: string | null
          subtotal: number
          system_entry_date: string
          taxa_cambio: number | null
          tipo: string
          total: number
          total_iva: number
          updated_at: string
          user_id: string
        }
        Insert: {
          assinatura_digital?: string | null
          buyer_faktura_id?: string | null
          buyer_user_id?: string | null
          certificate_number?: string | null
          cliente_id: string
          created_at?: string
          data_emissao?: string
          data_pagamento?: string | null
          data_vencimento: string
          desconto_global?: number | null
          desconto_global_valor?: number | null
          estado?: string
          guia_data_transporte?: string | null
          guia_matricula_viatura?: string | null
          guia_morada_carga?: string | null
          guia_morada_descarga?: string | null
          hash_anterior?: string | null
          hash_doc?: string | null
          hash_extracto?: string | null
          id?: string
          incluir_saft?: boolean | null
          is_locked?: boolean | null
          metodo_pagamento?: string | null
          moeda?: string | null
          numero: string
          observacoes?: string | null
          order_reference_id?: string | null
          order_reference_numero?: string | null
          periodo_contabilistico?: string | null
          periodo_global_fim?: string | null
          periodo_global_inicio?: string | null
          qr_code?: string | null
          referencia_pagamento?: string | null
          serie?: string
          signature_hash?: string | null
          subtotal?: number
          system_entry_date?: string
          taxa_cambio?: number | null
          tipo: string
          total?: number
          total_iva?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          assinatura_digital?: string | null
          buyer_faktura_id?: string | null
          buyer_user_id?: string | null
          certificate_number?: string | null
          cliente_id?: string
          created_at?: string
          data_emissao?: string
          data_pagamento?: string | null
          data_vencimento?: string
          desconto_global?: number | null
          desconto_global_valor?: number | null
          estado?: string
          guia_data_transporte?: string | null
          guia_matricula_viatura?: string | null
          guia_morada_carga?: string | null
          guia_morada_descarga?: string | null
          hash_anterior?: string | null
          hash_doc?: string | null
          hash_extracto?: string | null
          id?: string
          incluir_saft?: boolean | null
          is_locked?: boolean | null
          metodo_pagamento?: string | null
          moeda?: string | null
          numero?: string
          observacoes?: string | null
          order_reference_id?: string | null
          order_reference_numero?: string | null
          periodo_contabilistico?: string | null
          periodo_global_fim?: string | null
          periodo_global_inicio?: string | null
          qr_code?: string | null
          referencia_pagamento?: string | null
          serie?: string
          signature_hash?: string | null
          subtotal?: number
          system_entry_date?: string
          taxa_cambio?: number | null
          tipo?: string
          total?: number
          total_iva?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "faturas_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
        ]
      }
      fk244_challenge: {
        Row: {
          ativo: boolean
          duracao_horas: number
          faturas_gratis: number
          fim: string
          id: string
          inicio: string
          total_vagas: number
          updated_at: string
        }
        Insert: {
          ativo?: boolean
          duracao_horas?: number
          faturas_gratis?: number
          fim?: string
          id?: string
          inicio?: string
          total_vagas?: number
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          duracao_horas?: number
          faturas_gratis?: number
          fim?: string
          id?: string
          inicio?: string
          total_vagas?: number
          updated_at?: string
        }
        Relationships: []
      }
      fk244_participants: {
        Row: {
          data_registo: string
          faturas_usadas: number
          id: string
          posicao: number
          user_id: string
        }
        Insert: {
          data_registo?: string
          faturas_usadas?: number
          id?: string
          posicao: number
          user_id: string
        }
        Update: {
          data_registo?: string
          faturas_usadas?: number
          id?: string
          posicao?: number
          user_id?: string
        }
        Relationships: []
      }
      fornecedores: {
        Row: {
          created_at: string
          email: string | null
          endereco: string
          id: string
          nif: string
          nome: string
          telefone: string | null
          tipo: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          endereco: string
          id?: string
          nif: string
          nome: string
          telefone?: string | null
          tipo?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string | null
          endereco?: string
          id?: string
          nif?: string
          nome?: string
          telefone?: string | null
          tipo?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      host_stores: {
        Row: {
          created_at: string
          descricao: string | null
          endereco: string
          id: string
          is_active: boolean
          latitude: number | null
          logo_url: string | null
          longitude: number | null
          nome: string
          raio_metros: number
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          descricao?: string | null
          endereco: string
          id?: string
          is_active?: boolean
          latitude?: number | null
          logo_url?: string | null
          longitude?: number | null
          nome: string
          raio_metros?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          descricao?: string | null
          endereco?: string
          id?: string
          is_active?: boolean
          latitude?: number | null
          logo_url?: string | null
          longitude?: number | null
          nome?: string
          raio_metros?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      invoice_sends: {
        Row: {
          channel: Database["public"]["Enums"]["send_channel"]
          created_at: string
          delivered_at: string | null
          external_message_id: string | null
          failed_at: string | null
          failure_reason: string | null
          fallback_used: boolean
          fatura_id: string
          id: string
          max_retries: number
          pdf_url: string | null
          read_at: string | null
          recipient: string
          retry_count: number
          sent_at: string | null
          status: Database["public"]["Enums"]["send_status"] | null
          updated_at: string
          user_id: string
        }
        Insert: {
          channel: Database["public"]["Enums"]["send_channel"]
          created_at?: string
          delivered_at?: string | null
          external_message_id?: string | null
          failed_at?: string | null
          failure_reason?: string | null
          fallback_used?: boolean
          fatura_id: string
          id?: string
          max_retries?: number
          pdf_url?: string | null
          read_at?: string | null
          recipient: string
          retry_count?: number
          sent_at?: string | null
          status?: Database["public"]["Enums"]["send_status"] | null
          updated_at?: string
          user_id: string
        }
        Update: {
          channel?: Database["public"]["Enums"]["send_channel"]
          created_at?: string
          delivered_at?: string | null
          external_message_id?: string | null
          failed_at?: string | null
          failure_reason?: string | null
          fallback_used?: boolean
          fatura_id?: string
          id?: string
          max_retries?: number
          pdf_url?: string | null
          read_at?: string | null
          recipient?: string
          retry_count?: number
          sent_at?: string | null
          status?: Database["public"]["Enums"]["send_status"] | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_sends_fatura_id_fkey"
            columns: ["fatura_id"]
            isOneToOne: false
            referencedRelation: "faturas"
            referencedColumns: ["id"]
          },
        ]
      }
      itens_fatura: {
        Row: {
          created_at: string
          desconto: number
          fatura_id: string
          id: string
          preco_unitario: number
          produto_id: string
          quantidade: number
          subtotal: number
          tax_exemption_code: string | null
          tax_exemption_reason: string | null
          taxa_iva: number
          total: number
          valor_iva: number
        }
        Insert: {
          created_at?: string
          desconto?: number
          fatura_id: string
          id?: string
          preco_unitario: number
          produto_id: string
          quantidade: number
          subtotal: number
          tax_exemption_code?: string | null
          tax_exemption_reason?: string | null
          taxa_iva?: number
          total: number
          valor_iva: number
        }
        Update: {
          created_at?: string
          desconto?: number
          fatura_id?: string
          id?: string
          preco_unitario?: number
          produto_id?: string
          quantidade?: number
          subtotal?: number
          tax_exemption_code?: string | null
          tax_exemption_reason?: string | null
          taxa_iva?: number
          total?: number
          valor_iva?: number
        }
        Relationships: [
          {
            foreignKeyName: "itens_fatura_fatura_id_fkey"
            columns: ["fatura_id"]
            isOneToOne: false
            referencedRelation: "faturas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itens_fatura_produto_id_fkey"
            columns: ["produto_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["id"]
          },
        ]
      }
      landing_events: {
        Row: {
          created_at: string
          event_name: string
          id: string
          label: string | null
          metadata: Json | null
          referrer: string | null
          section: string | null
          session_id: string | null
          url: string | null
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string
          event_name: string
          id?: string
          label?: string | null
          metadata?: Json | null
          referrer?: string | null
          section?: string | null
          session_id?: string | null
          url?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          event_name?: string
          id?: string
          label?: string | null
          metadata?: Json | null
          referrer?: string | null
          section?: string | null
          session_id?: string | null
          url?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      landing_partners: {
        Row: {
          created_at: string
          created_by: string
          display_name: string
          id: string
          logo_url: string
          partner_type: "empresa" | "fornecedor" | "financiador"
          published: boolean
          source_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          display_name: string
          id?: string
          logo_url: string
          partner_type: "empresa" | "fornecedor" | "financiador"
          published?: boolean
          source_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          display_name?: string
          id?: string
          logo_url?: string
          partner_type?: "empresa" | "fornecedor" | "financiador"
          published?: boolean
          source_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          message: string
          read: boolean
          title: string
          type: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          message: string
          read?: boolean
          title: string
          type?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          read?: boolean
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      rede_fornecedores: {
        Row: {
          autor_user_id: string
          categoria: string
          contacto_email: string | null
          contacto_telefone: string | null
          created_at: string
          descricao: string | null
          estado: string
          fornecedor_user_id: string | null
          hash_conteudo: string | null
          id: string
          nif: string
          nome_comercial: string
          updated_at: string
          verificado_em: string | null
          verificado_por: string | null
        }
        Insert: {
          autor_user_id: string
          categoria: string
          contacto_email?: string | null
          contacto_telefone?: string | null
          created_at?: string
          descricao?: string | null
          estado?: string
          fornecedor_user_id?: string | null
          hash_conteudo?: string | null
          id?: string
          nif: string
          nome_comercial: string
          updated_at?: string
          verificado_em?: string | null
          verificado_por?: string | null
        }
        Update: {
          autor_user_id?: string
          categoria?: string
          contacto_email?: string | null
          contacto_telefone?: string | null
          created_at?: string
          descricao?: string | null
          estado?: string
          fornecedor_user_id?: string | null
          hash_conteudo?: string | null
          id?: string
          nif?: string
          nome_comercial?: string
          updated_at?: string
          verificado_em?: string | null
          verificado_por?: string | null
        }
        Relationships: []
      }
      seguradoras_parceiras: {
        Row: {
          ativo: boolean
          created_at: string
          id: string
          licenca_arseg: string
          licenca_verificada: boolean
          nif: string
          nome: string
          owner_user_id: string
          produtos: string[]
          updated_at: string
        }
        Insert: {
          ativo?: boolean
          created_at?: string
          id?: string
          licenca_arseg: string
          licenca_verificada?: boolean
          nif: string
          nome: string
          owner_user_id: string
          produtos?: string[]
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          id?: string
          licenca_arseg?: string
          licenca_verificada?: boolean
          nif?: string
          nome?: string
          owner_user_id?: string
          produtos?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      papel_eventos: {
        Row: {
          actor_user_id: string | null
          banco_id: string | null
          created_at: string
          empresa_user_id: string | null
          id: string
          payload: Json
          pedido_id: string | null
          tipo: string
        }
        Insert: {
          actor_user_id?: string | null
          banco_id?: string | null
          created_at?: string
          empresa_user_id?: string | null
          id?: string
          payload?: Json
          pedido_id?: string | null
          tipo: string
        }
        Update: {
          actor_user_id?: string | null
          banco_id?: string | null
          created_at?: string
          empresa_user_id?: string | null
          id?: string
          payload?: Json
          pedido_id?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "papel_eventos_banco_id_fkey"
            columns: ["banco_id"]
            isOneToOne: false
            referencedRelation: "bancos_parceiros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "papel_eventos_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos_credito"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_links: {
        Row: {
          amount: number
          code: string
          created_at: string
          currency: string
          description: string | null
          expires_at: string | null
          fatura_id: string | null
          id: string
          max_uses: number | null
          metadata: Json | null
          paid_at: string | null
          status: string
          transaction_id: string | null
          updated_at: string
          use_count: number | null
          user_id: string
        }
        Insert: {
          amount?: number
          code: string
          created_at?: string
          currency?: string
          description?: string | null
          expires_at?: string | null
          fatura_id?: string | null
          id?: string
          max_uses?: number | null
          metadata?: Json | null
          paid_at?: string | null
          status?: string
          transaction_id?: string | null
          updated_at?: string
          use_count?: number | null
          user_id: string
        }
        Update: {
          amount?: number
          code?: string
          created_at?: string
          currency?: string
          description?: string | null
          expires_at?: string | null
          fatura_id?: string | null
          id?: string
          max_uses?: number | null
          metadata?: Json | null
          paid_at?: string | null
          status?: string
          transaction_id?: string | null
          updated_at?: string
          use_count?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_links_fatura_id_fkey"
            columns: ["fatura_id"]
            isOneToOne: false
            referencedRelation: "faturas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_links_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      pedidos_credito: {
        Row: {
          banco_id: string | null
          created_at: string
          dossier: Json
          empresa_id: string | null
          estado: string
          finalidade: string | null
          id: string
          notas_analista: string | null
          score_no_pedido: number | null
          updated_at: string
          user_id: string
          valor_solicitado: number
          valor_sugerido: number | null
        }
        Insert: {
          banco_id?: string | null
          created_at?: string
          dossier?: Json
          empresa_id?: string | null
          estado?: string
          finalidade?: string | null
          id?: string
          notas_analista?: string | null
          score_no_pedido?: number | null
          updated_at?: string
          user_id: string
          valor_solicitado: number
          valor_sugerido?: number | null
        }
        Update: {
          banco_id?: string | null
          created_at?: string
          dossier?: Json
          empresa_id?: string | null
          estado?: string
          finalidade?: string | null
          id?: string
          notas_analista?: string | null
          score_no_pedido?: number | null
          updated_at?: string
          user_id?: string
          valor_solicitado?: number
          valor_sugerido?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "pedidos_credito_banco_id_fkey"
            columns: ["banco_id"]
            isOneToOne: false
            referencedRelation: "bancos_parceiros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedidos_credito_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      pedido_mensagens: {
        Row: {
          author_user_id: string
          body: string | null
          created_at: string
          file_name: string | null
          file_path: string | null
          file_size: number | null
          id: string
          mime_type: string | null
          pedido_id: string
        }
        Insert: {
          author_user_id: string
          body?: string | null
          created_at?: string
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          id?: string
          mime_type?: string | null
          pedido_id: string
        }
        Update: {
          author_user_id?: string
          body?: string | null
          created_at?: string
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          id?: string
          mime_type?: string | null
          pedido_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pedido_mensagens_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos_credito"
            referencedColumns: ["id"]
          },
        ]
      }
      produtos: {
        Row: {
          barcode: string | null
          categoria: string | null
          codigo: string
          created_at: string
          descricao: string | null
          id: string
          imagem_url: string | null
          iva_incluido: boolean
          marca: string | null
          nome: string
          preco_unitario: number
          stock: number | null
          stock_minimo: number | null
          taxa_iva: number
          tipo: string
          unidade: string
          updated_at: string
          user_id: string
        }
        Insert: {
          barcode?: string | null
          categoria?: string | null
          codigo: string
          created_at?: string
          descricao?: string | null
          id?: string
          imagem_url?: string | null
          iva_incluido?: boolean
          marca?: string | null
          nome: string
          preco_unitario: number
          stock?: number | null
          stock_minimo?: number | null
          taxa_iva?: number
          tipo: string
          unidade: string
          updated_at?: string
          user_id: string
        }
        Update: {
          barcode?: string | null
          categoria?: string | null
          codigo?: string
          created_at?: string
          descricao?: string | null
          id?: string
          imagem_url?: string | null
          iva_incluido?: boolean
          marca?: string | null
          nome?: string
          preco_unitario?: number
          stock?: number | null
          stock_minimo?: number | null
          taxa_iva?: number
          tipo?: string
          unidade?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          account_type: string
          approval_status: string
          approved_at: string | null
          approved_by: string | null
          avatar_url: string | null
          bi_numero: string | null
          block_reason: string | null
          blocked_at: string | null
          blocked_by: string | null
          created_at: string
          data_nascimento: string | null
          email: string
          faktura_id: string | null
          iban_institucional: string | null
          id: string
          is_blocked: boolean
          id_doc_back_url: string | null
          id_doc_front_url: string | null
          id_doc_nif_url: string | null
          instituicao_nome: string | null
          integracao_contacto: string | null
          licenca_numero: string | null
          morada: string | null
          nif: string | null
          nome: string
          page_permissions: Record<string, boolean>
          produtos_seguro: string[] | null
          referral_code: string | null
          referred_by: string | null
          registo_numero: string | null
          rejection_reason: string | null
          responsavel_cargo: string | null
          responsavel_nome: string | null
          sector_actividade: string | null
          seller_subtype: string | null
          telefone: string | null
          tipo: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          account_type?: string
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          avatar_url?: string | null
          bi_numero?: string | null
          block_reason?: string | null
          blocked_at?: string | null
          blocked_by?: string | null
          created_at?: string
          data_nascimento?: string | null
          email: string
          faktura_id?: string | null
          iban_institucional?: string | null
          id?: string
          is_blocked?: boolean
          id_doc_back_url?: string | null
          id_doc_front_url?: string | null
          id_doc_nif_url?: string | null
          instituicao_nome?: string | null
          integracao_contacto?: string | null
          licenca_numero?: string | null
          morada?: string | null
          nif?: string | null
          nome: string
          page_permissions?: Record<string, boolean>
          produtos_seguro?: string[] | null
          referral_code?: string | null
          referred_by?: string | null
          registo_numero?: string | null
          rejection_reason?: string | null
          responsavel_cargo?: string | null
          responsavel_nome?: string | null
          sector_actividade?: string | null
          seller_subtype?: string | null
          telefone?: string | null
          tipo?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          account_type?: string
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          avatar_url?: string | null
          bi_numero?: string | null
          block_reason?: string | null
          blocked_at?: string | null
          blocked_by?: string | null
          created_at?: string
          data_nascimento?: string | null
          email?: string
          faktura_id?: string | null
          iban_institucional?: string | null
          id?: string
          is_blocked?: boolean
          id_doc_back_url?: string | null
          id_doc_front_url?: string | null
          id_doc_nif_url?: string | null
          instituicao_nome?: string | null
          integracao_contacto?: string | null
          licenca_numero?: string | null
          morada?: string | null
          nif?: string | null
          nome?: string
          page_permissions?: Record<string, boolean>
          produtos_seguro?: string[] | null
          referral_code?: string | null
          referred_by?: string | null
          registo_numero?: string | null
          rejection_reason?: string | null
          responsavel_cargo?: string | null
          responsavel_nome?: string | null
          sector_actividade?: string | null
          seller_subtype?: string | null
          telefone?: string | null
          tipo?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      proforma_conversions: {
        Row: {
          converted_at: string
          fatura_id: string
          id: string
          notes: string | null
          proforma_id: string
          user_id: string
        }
        Insert: {
          converted_at?: string
          fatura_id: string
          id?: string
          notes?: string | null
          proforma_id: string
          user_id: string
        }
        Update: {
          converted_at?: string
          fatura_id?: string
          id?: string
          notes?: string | null
          proforma_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "proforma_conversions_fatura_id_fkey"
            columns: ["fatura_id"]
            isOneToOne: false
            referencedRelation: "faturas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proforma_conversions_proforma_id_fkey"
            columns: ["proforma_id"]
            isOneToOne: false
            referencedRelation: "faturas"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          created_at: string
          id: string
          referred_user_id: string
          referrer_id: string
          reward_type: string
          reward_value: number
          status: string
          user_type: string
        }
        Insert: {
          created_at?: string
          id?: string
          referred_user_id: string
          referrer_id: string
          reward_type: string
          reward_value?: number
          status?: string
          user_type: string
        }
        Update: {
          created_at?: string
          id?: string
          referred_user_id?: string
          referrer_id?: string
          reward_type?: string
          reward_value?: number
          status?: string
          user_type?: string
        }
        Relationships: []
      }
      revenue_splits: {
        Row: {
          created_at: string
          host_percentage: number
          host_store_id: string
          id: string
          is_active: boolean
          sub_store_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          host_percentage?: number
          host_store_id: string
          id?: string
          is_active?: boolean
          sub_store_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          host_percentage?: number
          host_store_id?: string
          id?: string
          is_active?: boolean
          sub_store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "revenue_splits_host_store_id_fkey"
            columns: ["host_store_id"]
            isOneToOne: false
            referencedRelation: "host_stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "revenue_splits_sub_store_id_fkey"
            columns: ["sub_store_id"]
            isOneToOne: false
            referencedRelation: "sub_stores"
            referencedColumns: ["id"]
          },
        ]
      }
      saft_submissions: {
        Row: {
          agt_reference: string | null
          attempts: number
          created_at: string
          error_message: string | null
          id: string
          last_attempt_at: string | null
          period: string
          status: string
          submitted_at: string | null
          updated_at: string
          user_id: string
          xml_hash: string | null
          xml_path: string | null
        }
        Insert: {
          agt_reference?: string | null
          attempts?: number
          created_at?: string
          error_message?: string | null
          id?: string
          last_attempt_at?: string | null
          period: string
          status?: string
          submitted_at?: string | null
          updated_at?: string
          user_id: string
          xml_hash?: string | null
          xml_path?: string | null
        }
        Update: {
          agt_reference?: string | null
          attempts?: number
          created_at?: string
          error_message?: string | null
          id?: string
          last_attempt_at?: string | null
          period?: string
          status?: string
          submitted_at?: string | null
          updated_at?: string
          user_id?: string
          xml_hash?: string | null
          xml_path?: string | null
        }
        Relationships: []
      }
      saft_uploads: {
        Row: {
          created_at: string
          empresa_id: string | null
          estado: string
          file_name: string
          file_path: string | null
          file_size: number | null
          hash_control: string | null
          id: string
          nif_ficheiro: string | null
          num_documentos: number
          pedido_id: string | null
          periodo_fim: string | null
          periodo_inicio: string | null
          periodo_label: string | null
          produtos: Json
          revisado_em: string | null
          revisado_por: string | null
          software_cert_number: string | null
          total_vendas: number
          updated_at: string
          validacao_notas: string | null
          user_id: string
          vendas_por_mes: Json
        }
        Insert: {
          created_at?: string
          empresa_id?: string | null
          estado?: string
          file_name: string
          file_path?: string | null
          file_size?: number | null
          hash_control?: string | null
          id?: string
          nif_ficheiro?: string | null
          num_documentos?: number
          pedido_id?: string | null
          periodo_fim?: string | null
          periodo_inicio?: string | null
          periodo_label?: string | null
          produtos?: Json
          revisado_em?: string | null
          revisado_por?: string | null
          software_cert_number?: string | null
          total_vendas?: number
          updated_at?: string
          validacao_notas?: string | null
          user_id: string
          vendas_por_mes?: Json
        }
        Update: {
          created_at?: string
          empresa_id?: string | null
          estado?: string
          file_name?: string
          file_path?: string | null
          file_size?: number | null
          hash_control?: string | null
          id?: string
          nif_ficheiro?: string | null
          num_documentos?: number
          pedido_id?: string | null
          periodo_fim?: string | null
          periodo_inicio?: string | null
          periodo_label?: string | null
          produtos?: Json
          revisado_em?: string | null
          revisado_por?: string | null
          software_cert_number?: string | null
          total_vendas?: number
          updated_at?: string
          validacao_notas?: string | null
          user_id?: string
          vendas_por_mes?: Json
        }
        Relationships: [
          {
            foreignKeyName: "saft_uploads_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saft_uploads_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos_credito"
            referencedColumns: ["id"]
          },
        ]
      }
      score_historico: {
        Row: {
          created_at: string
          empresa_id: string | null
          fatores: Json
          id: string
          nivel: string
          periodo: string
          score: number
          user_id: string
        }
        Insert: {
          created_at?: string
          empresa_id?: string | null
          fatores?: Json
          id?: string
          nivel?: string
          periodo: string
          score: number
          user_id: string
        }
        Update: {
          created_at?: string
          empresa_id?: string | null
          fatores?: Json
          id?: string
          nivel?: string
          periodo?: string
          score?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "score_historico_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      seguros_pedidos: {
        Row: {
          actividade: string | null
          contacto: string | null
          created_at: string
          empresa_id: string | null
          estado: string
          id: string
          notas: string | null
          num_trabalhadores: number
          tipo: string
          updated_at: string
          user_id: string
          valor_seguro: number
        }
        Insert: {
          actividade?: string | null
          contacto?: string | null
          created_at?: string
          empresa_id?: string | null
          estado?: string
          id?: string
          notas?: string | null
          num_trabalhadores?: number
          tipo: string
          updated_at?: string
          user_id: string
          valor_seguro?: number
        }
        Update: {
          actividade?: string | null
          contacto?: string | null
          created_at?: string
          empresa_id?: string | null
          estado?: string
          id?: string
          notas?: string | null
          num_trabalhadores?: number
          tipo?: string
          updated_at?: string
          user_id?: string
          valor_seguro?: number
        }
        Relationships: [
          {
            foreignKeyName: "seguros_pedidos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_products: {
        Row: {
          avg_price: number
          barcode: string
          categoria: string | null
          created_at: string
          id: string
          imagem_url: string | null
          marca: string | null
          max_price: number
          merchant_count: number
          min_price: number
          nome: string
          updated_at: string
        }
        Insert: {
          avg_price?: number
          barcode: string
          categoria?: string | null
          created_at?: string
          id?: string
          imagem_url?: string | null
          marca?: string | null
          max_price?: number
          merchant_count?: number
          min_price?: number
          nome: string
          updated_at?: string
        }
        Update: {
          avg_price?: number
          barcode?: string
          categoria?: string | null
          created_at?: string
          id?: string
          imagem_url?: string | null
          marca?: string | null
          max_price?: number
          merchant_count?: number
          min_price?: number
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      stock_movements: {
        Row: {
          created_at: string
          id: string
          notes: string | null
          produto_id: string
          quantity_after: number
          quantity_before: number
          quantity_change: number
          reference: string | null
          type: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          notes?: string | null
          produto_id: string
          quantity_after?: number
          quantity_before?: number
          quantity_change?: number
          reference?: string | null
          type?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          notes?: string | null
          produto_id?: string
          quantity_after?: number
          quantity_before?: number
          quantity_change?: number
          reference?: string | null
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_produto_id_fkey"
            columns: ["produto_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["id"]
          },
        ]
      }
      sub_stores: {
        Row: {
          approved: boolean
          created_at: string
          descricao: string | null
          host_store_id: string
          id: string
          is_active: boolean
          latitude: number | null
          logo_url: string | null
          longitude: number | null
          nome: string
          updated_at: string
          user_id: string
        }
        Insert: {
          approved?: boolean
          created_at?: string
          descricao?: string | null
          host_store_id: string
          id?: string
          is_active?: boolean
          latitude?: number | null
          logo_url?: string | null
          longitude?: number | null
          nome: string
          updated_at?: string
          user_id: string
        }
        Update: {
          approved?: boolean
          created_at?: string
          descricao?: string | null
          host_store_id?: string
          id?: string
          is_active?: boolean
          latitude?: number | null
          logo_url?: string | null
          longitude?: number | null
          nome?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sub_stores_host_store_id_fkey"
            columns: ["host_store_id"]
            isOneToOne: false
            referencedRelation: "host_stores"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_automation: {
        Row: {
          downgrade_automatico: boolean
          graca_7_dias: boolean
          id: string
          notificar_3_dias: boolean
          notificar_7_dias: boolean
          notificar_no_dia: boolean
          updated_at: string
        }
        Insert: {
          downgrade_automatico?: boolean
          graca_7_dias?: boolean
          id?: string
          notificar_3_dias?: boolean
          notificar_7_dias?: boolean
          notificar_no_dia?: boolean
          updated_at?: string
        }
        Update: {
          downgrade_automatico?: boolean
          graca_7_dias?: boolean
          id?: string
          notificar_3_dias?: boolean
          notificar_7_dias?: boolean
          notificar_no_dia?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      subscription_invoices: {
        Row: {
          attempts: number
          created_at: string
          documents_count: number
          documents_fee: number
          error_message: string | null
          id: string
          last_attempt_at: string | null
          paid_at: string | null
          payment_method: string | null
          payment_reference: string | null
          period_end: string
          period_start: string
          plan_fee: number
          status: string
          subscription_id: string
          total: number
          updated_at: string
          user_id: string
        }
        Insert: {
          attempts?: number
          created_at?: string
          documents_count?: number
          documents_fee?: number
          error_message?: string | null
          id?: string
          last_attempt_at?: string | null
          paid_at?: string | null
          payment_method?: string | null
          payment_reference?: string | null
          period_end: string
          period_start: string
          plan_fee?: number
          status?: string
          subscription_id: string
          total?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          attempts?: number
          created_at?: string
          documents_count?: number
          documents_fee?: number
          error_message?: string | null
          id?: string
          last_attempt_at?: string | null
          paid_at?: string | null
          payment_method?: string | null
          payment_reference?: string | null
          period_end?: string
          period_start?: string
          plan_fee?: number
          status?: string
          subscription_id?: string
          total?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_invoices_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_plans: {
        Row: {
          ativo: boolean
          created_at: string
          descricao: string | null
          dias_gratis: number
          faturas_max: number | null
          features: Json
          id: string
          marca_dagua: boolean
          nome: string
          periodo: string
          preco_mensal: number
          updated_at: string
        }
        Insert: {
          ativo?: boolean
          created_at?: string
          descricao?: string | null
          dias_gratis?: number
          faturas_max?: number | null
          features?: Json
          id?: string
          marca_dagua?: boolean
          nome: string
          periodo?: string
          preco_mensal?: number
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          descricao?: string | null
          dias_gratis?: number
          faturas_max?: number | null
          features?: Json
          id?: string
          marca_dagua?: boolean
          nome?: string
          periodo?: string
          preco_mensal?: number
          updated_at?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          auto_renew: boolean
          created_at: string
          current_period_end: string
          current_period_start: string
          grace_until: string | null
          id: string
          multicaixa_token: string | null
          next_billing_at: string
          payment_method: string
          per_doc_fee: number
          plan_fee: number
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          auto_renew?: boolean
          created_at?: string
          current_period_end?: string
          current_period_start?: string
          grace_until?: string | null
          id?: string
          multicaixa_token?: string | null
          next_billing_at?: string
          payment_method?: string
          per_doc_fee?: number
          plan_fee?: number
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          auto_renew?: boolean
          created_at?: string
          current_period_end?: string
          current_period_start?: string
          grace_until?: string | null
          id?: string
          multicaixa_token?: string | null
          next_billing_at?: string
          payment_method?: string
          per_doc_fee?: number
          plan_fee?: number
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      transactions: {
        Row: {
          amount: number
          completed_at: string | null
          created_at: string
          currency: string
          description: string | null
          external_reference: string | null
          failed_at: string | null
          failure_reason: string | null
          fatura_id: string | null
          id: string
          metadata: Json | null
          payment_method: string | null
          receiver_wallet_id: string | null
          reference: string | null
          sender_wallet_id: string | null
          status: string
          type: string
          updated_at: string
          user_id: string
        }
        Insert: {
          amount?: number
          completed_at?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          external_reference?: string | null
          failed_at?: string | null
          failure_reason?: string | null
          fatura_id?: string | null
          id?: string
          metadata?: Json | null
          payment_method?: string | null
          receiver_wallet_id?: string | null
          reference?: string | null
          sender_wallet_id?: string | null
          status?: string
          type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          completed_at?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          external_reference?: string | null
          failed_at?: string | null
          failure_reason?: string | null
          fatura_id?: string | null
          id?: string
          metadata?: Json | null
          payment_method?: string | null
          receiver_wallet_id?: string | null
          reference?: string | null
          sender_wallet_id?: string | null
          status?: string
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_fatura_id_fkey"
            columns: ["fatura_id"]
            isOneToOne: false
            referencedRelation: "faturas"
            referencedColumns: ["id"]
          },
        ]
      }
      user_credits: {
        Row: {
          created_at: string
          credits_remaining: number
          credits_used: number
          free_credits: number
          id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          credits_remaining?: number
          credits_used?: number
          free_credits?: number
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          credits_remaining?: number
          credits_used?: number
          free_credits?: number
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_subscriptions: {
        Row: {
          created_at: string
          estado: string
          expira: string
          granted_by: string | null
          id: string
          inicio: string
          notes: string | null
          plan_id: string
          trial_ends_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          estado?: string
          expira?: string
          granted_by?: string | null
          id?: string
          inicio?: string
          notes?: string | null
          plan_id: string
          trial_ends_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          estado?: string
          expira?: string
          granted_by?: string | null
          id?: string
          inicio?: string
          notes?: string | null
          plan_id?: string
          trial_ends_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      validacoes_saft: {
        Row: {
          certificado_ok: boolean
          created_at: string
          detalhes: Json
          formato_ok: boolean
          hash_control_ok: boolean
          id: string
          mensagem: string | null
          nif_ok: boolean
          upload_id: string
          user_id: string
        }
        Insert: {
          certificado_ok?: boolean
          created_at?: string
          detalhes?: Json
          formato_ok?: boolean
          hash_control_ok?: boolean
          id?: string
          mensagem?: string | null
          nif_ok?: boolean
          upload_id: string
          user_id: string
        }
        Update: {
          certificado_ok?: boolean
          created_at?: string
          detalhes?: Json
          formato_ok?: boolean
          hash_control_ok?: boolean
          id?: string
          mensagem?: string | null
          nif_ok?: boolean
          upload_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "validacoes_saft_upload_id_fkey"
            columns: ["upload_id"]
            isOneToOne: false
            referencedRelation: "saft_uploads"
            referencedColumns: ["id"]
          },
        ]
      }
      waitlist_leads: {
        Row: {
          created_at: string
          email: string
          id: string
          source: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          source?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          source?: string | null
        }
        Relationships: []
      }
      weekly_charges: {
        Row: {
          amount_mora: number
          amount_normal: number
          amount_total: number
          created_at: string
          id: string
          invoices_count: number
          paid_at: string | null
          status: string
          updated_at: string
          user_id: string
          week_start: string
        }
        Insert: {
          amount_mora?: number
          amount_normal?: number
          amount_total?: number
          created_at?: string
          id?: string
          invoices_count?: number
          paid_at?: string | null
          status?: string
          updated_at?: string
          user_id: string
          week_start: string
        }
        Update: {
          amount_mora?: number
          amount_normal?: number
          amount_total?: number
          created_at?: string
          id?: string
          invoices_count?: number
          paid_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
          week_start?: string
        }
        Relationships: []
      }
      documentos_acessos: {
        Row: {
          actor_user_id: string
          banco_id: string
          created_at: string
          documento_id: string
          id: string
        }
        Insert: {
          actor_user_id: string
          banco_id: string
          created_at?: string
          documento_id: string
          id?: string
        }
        Update: {
          actor_user_id?: string
          banco_id?: string
          created_at?: string
          documento_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "documentos_acessos_banco_id_fkey"
            columns: ["banco_id"]
            isOneToOne: false
            referencedRelation: "bancos_parceiros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_acessos_documento_id_fkey"
            columns: ["documento_id"]
            isOneToOne: false
            referencedRelation: "documentos_financiador"
            referencedColumns: ["id"]
          },
        ]
      }
      documentos_financiador: {
        Row: {
          banco_id: string
          created_at: string
          emitido_em: string | null
          estado: string
          id: string
          mime: string
          motivo_recusa: string | null
          nome_ficheiro: string
          revisto_em: string | null
          revisto_por: string | null
          storage_path: string
          submetido_por: string
          tamanho: number
          tipo_codigo: string
          valido_ate: string | null
          versao: number
        }
        Insert: {
          banco_id: string
          created_at?: string
          emitido_em?: string | null
          estado?: string
          id?: string
          mime: string
          motivo_recusa?: string | null
          nome_ficheiro: string
          revisto_em?: string | null
          revisto_por?: string | null
          storage_path: string
          submetido_por: string
          tamanho: number
          tipo_codigo: string
          valido_ate?: string | null
          versao?: number
        }
        Update: {
          banco_id?: string
          created_at?: string
          emitido_em?: string | null
          estado?: string
          id?: string
          mime?: string
          motivo_recusa?: string | null
          nome_ficheiro?: string
          revisto_em?: string | null
          revisto_por?: string | null
          storage_path?: string
          submetido_por?: string
          tamanho?: number
          tipo_codigo?: string
          valido_ate?: string | null
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "documentos_financiador_banco_id_fkey"
            columns: ["banco_id"]
            isOneToOne: false
            referencedRelation: "bancos_parceiros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_financiador_tipo_codigo_fkey"
            columns: ["tipo_codigo"]
            isOneToOne: false
            referencedRelation: "documentos_financiador_tipos"
            referencedColumns: ["codigo"]
          },
        ]
      }
      documentos_financiador_tipos: {
        Row: {
          aplica_a: string[]
          categoria: string
          codigo: string
          descricao: string
          nome: string
          obrigatorio: boolean
          ordem: number
          validade_meses: number | null
        }
        Insert: {
          aplica_a: string[]
          categoria: string
          codigo: string
          descricao: string
          nome: string
          obrigatorio?: boolean
          ordem?: number
          validade_meses?: number | null
        }
        Update: {
          aplica_a?: string[]
          categoria?: string
          codigo?: string
          descricao?: string
          nome?: string
          obrigatorio?: boolean
          ordem?: number
          validade_meses?: number | null
        }
        Relationships: []
      }
      financiador_referencia_contadores: {
        Row: {
          ano: number
          ultimo_numero: number
        }
        Insert: {
          ano: number
          ultimo_numero: number
        }
        Update: {
          ano?: number
          ultimo_numero?: number
        }
        Relationships: []
      }
      financiador_referencias: {
        Row: {
          ano: number
          banco_id: string
          created_at: string
          desembolso_id: string
          numero: number
          referencia: string
        }
        Insert: {
          ano: number
          banco_id: string
          created_at?: string
          desembolso_id: string
          numero: number
          referencia: string
        }
        Update: {
          ano?: number
          banco_id?: string
          created_at?: string
          desembolso_id?: string
          numero?: number
          referencia?: string
        }
        Relationships: [
          {
            foreignKeyName: "financiador_referencias_banco_id_fkey"
            columns: ["banco_id"]
            isOneToOne: false
            referencedRelation: "bancos_parceiros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financiador_referencias_desembolso_id_fkey"
            columns: ["desembolso_id"]
            isOneToOne: true
            referencedRelation: "desembolsos"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      banco_do_utilizador: { Args: { _user_id: string }; Returns: string }
      create_audit_log: {
        Args: {
          _action: string
          _entity_id: string
          _entity_type: string
          _new_data?: Json
          _old_data?: Json
          _user_id: string
        }
        Returns: string
      }
      create_communication_campaign: {
        Args: {
          p_body: string
          p_channel: "sms" | "whatsapp"
          p_contact_ids: string[]
          p_name: string
          p_template_id: string | null
        }
        Returns: string
      }
      decide_giro_credit_request: {
        Args: {
          _decisao: string
          _observacoes?: string | null
          _pedido_id: string
          _valor_aprovado?: number | null
        }
        Returns: string
      }
      decide_giro_credit_request_v2: {
        Args: {
          _decisao: string
          _observacoes?: string | null
          _pedido_id: string
          _prazo_meses?: number | null
          _taxa_juro?: number | null
          _taxa_juro_periodo?: string | null
          _valor_aprovado?: number | null
        }
        Returns: string
      }
      financiador_documentacao_estado: {
        Args: { _banco_id: string }
        Returns: {
          categoria: string
          codigo: string
          documento_id: string | null
          descricao: string
          estado: string
          motivo_recusa: string | null
          nome: string
          obrigatorio: boolean
          validade_meses: number | null
          valido_ate: string | null
          versao: number | null
        }[]
      }
      financiador_pode_financiar: {
        Args: { _banco_id: string }
        Returns: boolean
      }
      generate_atcud: {
        Args: { _numero: string; _serie: string }
        Returns: string
      }
      generate_faktura_id: { Args: never; Returns: string }
      generate_invoice_number: {
        Args: { _serie: string; _user_id: string }
        Returns: string
      }
      gerar_referencia_financiamento: {
        Args: { _desembolso_id: string }
        Returns: string
      }
      issue_agt_document: {
        Args: { _document: Json; _empresa_id: string; _items: Json }
        Returns: string
      }
      registar_cronograma_reembolso: {
        Args: { _desembolso_id: string; _parcelas: Json }
        Returns: number
      }
      registar_acesso_documento_financiador: {
        Args: { _documento_id: string }
        Returns: string
      }
      referencia_prestacao: {
        Args: { _numero_parcela: number; _referencia_base: string }
        Returns: string
      }
      submeter_comprovativo_reembolso: {
        Args: {
          _comprovativo_path: string
          _notas?: string | null
          _pagamento_id: string
          _parcela_id: string
          _valor: number
        }
        Returns: string
      }
      validar_comprovativo_reembolso: {
        Args: {
          _decisao: string
          _notas?: string | null
          _pagamento_id: string
        }
        Returns: undefined
      }
      generate_payment_link_code: { Args: never; Returns: string }
      generate_referral_code: { Args: never; Returns: string }
      get_user_companies: {
        Args: { _user_id: string }
        Returns: {
          email: string
          empresa_user_id: string
          faktura_id: string
          is_owner: boolean
          nome: string
          role: string
        }[]
      }
      get_user_role: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_company_member: {
        Args: { _empresa_user_id: string; _user_id: string }
        Returns: boolean
      }
      lookup_buyer_by_faktura_id: {
        Args: { _faktura_id: string }
        Returns: {
          email: string
          nif: string
          nome: string
          telefone: string
          user_id: string
        }[]
      }
      lookup_faktura_id_by_email: {
        Args: { _email: string }
        Returns: {
          faktura_id: string
          nome: string
        }[]
      }
      lookup_profile_by_faktura_id: {
        Args: { _faktura_id: string }
        Returns: {
          email: string
          nif: string
          nome: string
          telefone: string
          tipo: string
          user_id: string
        }[]
      }
      lookup_user_by_faktura_id: {
        Args: { _faktura_id: string }
        Returns: {
          email: string
          nome: string
          tipo: string
          user_id: string
        }[]
      }
      mark_overdue_invoices: { Args: { _user_id: string }; Returns: number }
      tem_papel: {
        Args: { _papel: string; _user_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role:
        | "admin"
        | "operador"
        | "contador"
        | "comprador"
        | "banco"
        | "seguradora"
      empresa_role: "gestor" | "operador" | "contador" | "visualizador"
      send_channel: "whatsapp" | "sms" | "email"
      send_status: "pending" | "sent" | "delivered" | "failed" | "read"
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
      app_role: [
        "admin",
        "operador",
        "contador",
        "comprador",
        "banco",
        "seguradora",
      ],
      empresa_role: ["gestor", "operador", "contador", "visualizador"],
      send_channel: ["whatsapp", "sms", "email"],
      send_status: ["pending", "sent", "delivered", "failed", "read"],
    },
  },
} as const
