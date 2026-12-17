import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Bell, Check, Loader2, MessageSquare, Pencil, Plus, Send, Trash2, Users } from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { toast } from 'sonner';

type Channel = 'sms' | 'whatsapp';
type Purpose = 'marketing' | 'transactional';

interface Contact {
  id: string;
  name: string;
  phone: string;
  channels: Channel[];
  tags: string[];
  marketing_opt_in: boolean;
  consent_source: string | null;
  consented_at: string | null;
  consent_revoked_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

interface Template {
  id: string;
  name: string;
  channel: Channel;
  purpose: Purpose;
  body: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

interface Campaign {
  id: string;
  name: string;
  channel: Channel;
  template_id: string | null;
  body: string;
  status: 'draft';
  created_by: string;
  created_at: string;
  updated_at: string;
}

type CampaignWithCount = Campaign & { recipient_count: number };

interface CampaignContact {
  campaign_id: string;
  contact_id: string;
  created_at: string;
}

type CommunicationTable<Row, Insert, Update> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

type CommunicationDatabase = Database & {
  public: Database['public'] & {
    Tables: Database['public']['Tables'] & {
      communication_contacts: CommunicationTable<
        Contact,
        Omit<Contact, 'id' | 'created_at' | 'updated_at'> & { id?: string; created_at?: string; updated_at?: string },
        Partial<Omit<Contact, 'id' | 'created_at' | 'created_by'>>
      >;
      communication_templates: CommunicationTable<
        Template,
        Omit<Template, 'id' | 'created_at' | 'updated_at'> & { id?: string; created_at?: string; updated_at?: string },
        Partial<Omit<Template, 'id' | 'created_at' | 'created_by'>>
      >;
      communication_campaigns: CommunicationTable<
        Campaign,
        Omit<Campaign, 'id' | 'created_at' | 'updated_at'> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        },
        Partial<Omit<Campaign, 'id' | 'created_at' | 'created_by'>>
      >;
      communication_campaign_contacts: CommunicationTable<
        CampaignContact,
        Omit<CampaignContact, 'created_at'> & { created_at?: string },
        Partial<CampaignContact>
      >;
    };
    Functions: Database['public']['Functions'] & {
      create_communication_campaign: {
        Args: {
          p_name: string;
          p_channel: Channel;
          p_body: string;
          p_template_id: string | null;
          p_contact_ids: string[];
        };
        Returns: string;
      };
    };
  };
};

const communicationDb = supabase as SupabaseClient<CommunicationDatabase>;

const initialContactForm = () => ({
  name: '',
  phone: '',
  channels: ['sms'] as Channel[],
  tags: '',
  marketingOptIn: false,
  consentSource: '',
});

const initialTemplateForm = () => ({
  name: '',
  channel: 'sms' as Channel,
  purpose: 'transactional' as Purpose,
  body: '',
});

function nomeCanal(channel: Channel) {
  return channel === 'sms' ? 'SMS' : 'WhatsApp';
}

function labelCanais(channels: Channel[]) {
  return channels.map(nomeCanal).join(' · ');
}

function ComunicacoesAdmin() {
  const { user } = useAuth();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [campaigns, setCampaigns] = useState<CampaignWithCount[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [contactForm, setContactForm] = useState(initialContactForm);
  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const [templateForm, setTemplateForm] = useState(initialTemplateForm);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [campaignName, setCampaignName] = useState('');
  const [campaignChannel, setCampaignChannel] = useState<Channel>('sms');
  const [campaignTemplateId, setCampaignTemplateId] = useState('');
  const [campaignBody, setCampaignBody] = useState('');
  const [selectedContactIds, setSelectedContactIds] = useState<string[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [contactsResult, templatesResult, campaignsResult, recipientsResult] = await Promise.all([
        communicationDb.from('communication_contacts').select('*').order('created_at', { ascending: false }),
        communicationDb.from('communication_templates').select('*').order('updated_at', { ascending: false }),
        communicationDb.from('communication_campaigns').select('*').order('created_at', { ascending: false }),
        communicationDb.from('communication_campaign_contacts').select('campaign_id'),
      ]);

      const firstError = contactsResult.error || templatesResult.error || campaignsResult.error || recipientsResult.error;
      if (firstError) throw firstError;

      const recipientCounts = new Map<string, number>();
      for (const recipient of recipientsResult.data) {
        recipientCounts.set(recipient.campaign_id, (recipientCounts.get(recipient.campaign_id) ?? 0) + 1);
      }

      setContacts(contactsResult.data);
      setTemplates(templatesResult.data);
      setCampaigns(campaignsResult.data.map(campaign => ({
        ...campaign,
        recipient_count: recipientCounts.get(campaign.id) ?? 0,
      })));
      setLoadError(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erro inesperado ao carregar comunicações.';
      setLoadError(message);
      toast.error('Não foi possível carregar o painel de comunicações.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const eligibleContacts = useMemo(
    () => contacts.filter(contact =>
      contact.marketing_opt_in && contact.channels.includes(campaignChannel)
    ),
    [contacts, campaignChannel],
  );

  const marketingTemplates = useMemo(
    () => templates.filter(template => template.purpose === 'marketing' && template.channel === campaignChannel),
    [templates, campaignChannel],
  );

  const guardarContacto = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) {
      toast.error('A sessão expirou. Inicia sessão novamente.');
      return;
    }

    const name = contactForm.name.trim();
    const phone = contactForm.phone.trim();
    const consentSource = contactForm.consentSource.trim();
    if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
      toast.error('Indica o telefone no formato internacional, por exemplo +244923000000.');
      return;
    }
    if (contactForm.channels.length === 0) {
      toast.error('Selecciona pelo menos um canal autorizado para este contacto.');
      return;
    }
    if (contactForm.marketingOptIn && !consentSource) {
      toast.error('Regista onde foi obtido o consentimento antes de incluir campanhas.');
      return;
    }

    const previous = contacts.find(contact => contact.id === editingContactId);
    const now = new Date().toISOString();
    const consentGranted = contactForm.marketingOptIn
      && (!previous?.marketing_opt_in || previous.consent_source !== consentSource);
    const payload = {
      name,
      phone,
      channels: contactForm.channels,
      tags: contactForm.tags.split(',').map(tag => tag.trim()).filter(Boolean),
      marketing_opt_in: contactForm.marketingOptIn,
      consent_source: consentSource || previous?.consent_source || null,
      consented_at: consentGranted ? now : previous?.consented_at ?? null,
      consent_revoked_at: contactForm.marketingOptIn
        ? null
        : previous?.marketing_opt_in
          ? now
          : previous?.consent_revoked_at ?? null,
      updated_at: now,
    };

    setSaving(true);
    try {
      const result = editingContactId
        ? await communicationDb.from('communication_contacts').update(payload).eq('id', editingContactId)
        : await communicationDb.from('communication_contacts').insert({
            ...payload,
            created_by: user.id,
          });
      if (result.error) throw result.error;

      toast.success(editingContactId ? 'Contacto actualizado.' : 'Contacto adicionado.');
      setContactForm(initialContactForm());
      setEditingContactId(null);
      await loadData();
    } catch (error) {
      toast.error(error instanceof Error ? `Não foi possível guardar o contacto: ${error.message}` : 'Não foi possível guardar o contacto.');
    } finally {
      setSaving(false);
    }
  };

  const editarContacto = (contact: Contact) => {
    setEditingContactId(contact.id);
    setContactForm({
      name: contact.name,
      phone: contact.phone,
      channels: contact.channels,
      tags: contact.tags.join(', '),
      marketingOptIn: contact.marketing_opt_in,
      consentSource: contact.consent_source ?? '',
    });
  };

  const removerContacto = async (contact: Contact) => {
    if (!window.confirm(`Remover o contacto ${contact.name}?`)) return;
    setSaving(true);
    try {
      const { error } = await communicationDb.from('communication_contacts').delete().eq('id', contact.id);
      if (error) throw error;
      toast.success('Contacto removido.');
      await loadData();
    } catch (error) {
      toast.error(error instanceof Error
        ? `Não foi possível remover o contacto. Verifica se está num rascunho de campanha. ${error.message}`
        : 'Não foi possível remover o contacto.');
    } finally {
      setSaving(false);
    }
  };

  const guardarModelo = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) {
      toast.error('A sessão expirou. Inicia sessão novamente.');
      return;
    }
    const payload = {
      name: templateForm.name.trim(),
      channel: templateForm.channel,
      purpose: templateForm.purpose,
      body: templateForm.body.trim(),
      updated_at: new Date().toISOString(),
    };
    if (!payload.name || !payload.body) {
      toast.error('Preenche o nome e o conteúdo do modelo.');
      return;
    }

    setSaving(true);
    try {
      const result = editingTemplateId
        ? await communicationDb.from('communication_templates').update(payload).eq('id', editingTemplateId)
        : await communicationDb.from('communication_templates').insert({
            ...payload,
            created_by: user.id,
          });
      if (result.error) throw result.error;
      toast.success(editingTemplateId ? 'Modelo actualizado.' : 'Modelo criado.');
      setTemplateForm(initialTemplateForm());
      setEditingTemplateId(null);
      await loadData();
    } catch (error) {
      toast.error(error instanceof Error ? `Não foi possível guardar o modelo: ${error.message}` : 'Não foi possível guardar o modelo.');
    } finally {
      setSaving(false);
    }
  };

  const removerModelo = async (template: Template) => {
    if (!window.confirm(`Remover o modelo ${template.name}?`)) return;
    setSaving(true);
    try {
      const { error } = await communicationDb.from('communication_templates').delete().eq('id', template.id);
      if (error) throw error;
      toast.success('Modelo removido.');
      await loadData();
    } catch (error) {
      toast.error(error instanceof Error ? `Não foi possível remover o modelo: ${error.message}` : 'Não foi possível remover o modelo.');
    } finally {
      setSaving(false);
    }
  };

  const guardarCampanha = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!campaignName.trim() || !campaignBody.trim()) {
      toast.error('Preenche o nome e a mensagem da campanha.');
      return;
    }
    if (selectedContactIds.length === 0) {
      toast.error('Selecciona pelo menos um contacto com consentimento de marketing.');
      return;
    }

    setSaving(true);
    try {
      const { error } = await communicationDb.rpc('create_communication_campaign', {
        p_name: campaignName.trim(),
        p_channel: campaignChannel,
        p_body: campaignBody.trim(),
        p_template_id: campaignTemplateId || null,
        p_contact_ids: selectedContactIds,
      });
      if (error) throw error;
      toast.success('Rascunho guardado. O envio permanece desactivado até à integração oficial da Ziett.');
      setCampaignName('');
      setCampaignTemplateId('');
      setCampaignBody('');
      setSelectedContactIds([]);
      await loadData();
    } catch (error) {
      toast.error(error instanceof Error ? `Não foi possível guardar a campanha: ${error.message}` : 'Não foi possível guardar a campanha.');
    } finally {
      setSaving(false);
    }
  };

  const removerCampanha = async (campaign: Campaign) => {
    if (!window.confirm(`Remover o rascunho ${campaign.name}?`)) return;
    setSaving(true);
    try {
      const { error } = await communicationDb
        .from('communication_campaigns')
        .delete()
        .eq('id', campaign.id)
        .eq('status', 'draft');
      if (error) throw error;
      toast.success('Rascunho removido.');
      await loadData();
    } catch (error) {
      toast.error(error instanceof Error ? `Não foi possível remover o rascunho: ${error.message}` : 'Não foi possível remover o rascunho.');
    } finally {
      setSaving(false);
    }
  };

  const alternarCanalContacto = (channel: Channel) => {
    setContactForm(current => ({
      ...current,
      channels: current.channels.includes(channel)
        ? current.channels.filter(value => value !== channel)
        : [...current.channels, channel],
    }));
  };

  const alternarContactoCampanha = (contactId: string) => {
    setSelectedContactIds(current => current.includes(contactId)
      ? current.filter(id => id !== contactId)
      : [...current, contactId]);
  };

  const escolherCanalCampanha = (channel: Channel) => {
    setCampaignChannel(channel);
    setCampaignTemplateId('');
    setSelectedContactIds([]);
  };

  return (
    <MainLayout title="Comunicações" description="Contactos, modelos e campanhas Aptus. Apenas administradores podem aceder.">
      <div className="space-y-5">
        <Card className="border-warning/40 bg-warning/5">
          <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start">
            <MessageSquare className="mt-0.5 h-5 w-5 shrink-0 text-warning-foreground" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">Envios SMS/WhatsApp desactivados</p>
              <p className="text-sm text-muted-foreground">
                A base Ziett indicada é <code>https://api.ziett.co/c/v1</code>. Os rascunhos são guardados no Aptus,
                mas não enviamos mensagens até existir documentação do formato de envio e a chave estar configurada
                como secret no Supabase.
              </p>
            </div>
            <Badge variant="warning" className="w-fit shrink-0">API por configurar</Badge>
          </CardContent>
        </Card>

        {loadError && (
          <Card role="alert" className="border-destructive/40">
            <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold text-destructive">Não foi possível carregar os dados de comunicação.</p>
                <p className="mt-1 break-all text-xs text-muted-foreground">{loadError}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Confirma se a migração de comunicação foi aplicada no Supabase.
                </p>
              </div>
              <Button type="button" variant="outline" onClick={() => void loadData()}>Tentar novamente</Button>
            </CardContent>
          </Card>
        )}

        <Tabs defaultValue="overview" className="space-y-4">
          <TabsList className="grid h-auto w-full grid-cols-2 gap-1 sm:w-auto sm:grid-cols-4">
            <TabsTrigger value="overview">Resumo</TabsTrigger>
            <TabsTrigger value="contacts">Contactos</TabsTrigger>
            <TabsTrigger value="templates">Modelos</TabsTrigger>
            <TabsTrigger value="campaigns">Campanhas</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard icon={Users} label="Contactos" value={contacts.length} />
              <MetricCard icon={MessageSquare} label="Modelos" value={templates.length} />
              <MetricCard icon={Send} label="Rascunhos" value={campaigns.length} />
              <MetricCard icon={Bell} label="OTP por SMS" value="Desactivado" />
            </div>
            <Card>
              <CardHeader><CardTitle className="text-base">Estado dos canais</CardTitle></CardHeader>
              <CardContent className="space-y-3 text-sm">
                <StatusLine title="SMS" description="Envio bloqueado até à integração da API Ziett." />
                <StatusLine title="WhatsApp" description="Envio bloqueado até à integração da API Ziett." />
                <StatusLine title="Notificações no Aptus" description="As notificações dentro da aplicação continuam a funcionar." ready />
                <StatusLine title="OTP de confirmação e segundo factor" description="Desactivado; o login actual por email e palavra-passe não foi alterado." />
              </CardContent>
            </Card>
            <p className="text-xs text-muted-foreground">
              A base Ziett fornecida não inclui o contrato técnico de autenticação, payloads, modelos aprovados ou callbacks.
              Não são simulados envios nem estados de entrega.
            </p>
          </TabsContent>

          <TabsContent value="contacts" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{editingContactId ? 'Editar contacto' : 'Adicionar contacto'}</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={guardarContacto} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Nome" id="communication-contact-name">
                      <Input id="communication-contact-name" value={contactForm.name} maxLength={120} required
                        onChange={event => setContactForm(current => ({ ...current, name: event.target.value }))} />
                    </Field>
                    <Field label="Telefone em formato internacional" id="communication-contact-phone">
                      <Input id="communication-contact-phone" type="tel" placeholder="+244923000000" value={contactForm.phone}
                        autoComplete="tel" required
                        onChange={event => setContactForm(current => ({ ...current, phone: event.target.value }))} />
                    </Field>
                    <Field label="Etiquetas (separadas por vírgulas)" id="communication-contact-tags">
                      <Input id="communication-contact-tags" placeholder="clientes, Luanda" value={contactForm.tags}
                        onChange={event => setContactForm(current => ({ ...current, tags: event.target.value }))} />
                    </Field>
                    <fieldset className="space-y-2">
                      <legend className="text-sm font-medium">Canais autorizados</legend>
                      <div className="flex flex-wrap gap-4">
                        {(['sms', 'whatsapp'] as const).map(channel => (
                          <label key={channel} className="flex items-center gap-2 text-sm">
                            <input type="checkbox" checked={contactForm.channels.includes(channel)}
                              onChange={() => alternarCanalContacto(channel)} />
                            {nomeCanal(channel)}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  </div>
                  <div className="space-y-2 rounded-lg border p-4">
                    <label className="flex items-start gap-2 text-sm font-medium">
                      <input type="checkbox" checked={contactForm.marketingOptIn}
                        onChange={event => setContactForm(current => ({ ...current, marketingOptIn: event.target.checked }))} />
                      <span>Este contacto autorizou receber campanhas de marketing.</span>
                    </label>
                    <Field label="Origem/registo do consentimento" id="communication-consent-source">
                      <Input id="communication-consent-source" value={contactForm.consentSource}
                        placeholder="Ex.: formulário do site, 16/12/2026"
                        disabled={!contactForm.marketingOptIn}
                        onChange={event => setContactForm(current => ({ ...current, consentSource: event.target.value }))} />
                    </Field>
                    <p className="text-xs text-muted-foreground">
                      Só contactos com consentimento registado e canal autorizado podem ser incluídos em rascunhos de campanha.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" disabled={saving}>
                      {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                      {editingContactId ? 'Guardar alterações' : 'Adicionar contacto'}
                    </Button>
                    {editingContactId && (
                      <Button type="button" variant="outline" onClick={() => {
                        setEditingContactId(null);
                        setContactForm(initialContactForm());
                      }}>Cancelar edição</Button>
                    )}
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="text-base">Contactos ({contacts.length})</CardTitle></CardHeader>
              <CardContent>
                {loading ? <LoadingRows /> : contacts.length === 0
                  ? <EmptyState text="Ainda não há contactos." />
                  : <div className="divide-y">
                    {contacts.map(contact => (
                      <div key={contact.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{contact.name}</p>
                          <p className="text-sm text-muted-foreground">{contact.phone} · {labelCanais(contact.channels)}</p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {contact.tags.length ? contact.tags.join(', ') : 'Sem etiquetas'} · {contact.marketing_opt_in ? 'Consentimento registado' : 'Sem consentimento de marketing'}
                          </p>
                        </div>
                        <div className="flex shrink-0 gap-2">
                          <Button type="button" variant="outline" size="sm" onClick={() => editarContacto(contact)}>
                            <Pencil className="mr-1.5 h-3.5 w-3.5" />Editar
                          </Button>
                          <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => void removerContacto(contact)}>
                            <Trash2 className="mr-1.5 h-3.5 w-3.5" />Remover
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                }
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="templates" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{editingTemplateId ? 'Editar modelo' : 'Criar modelo'}</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={guardarModelo} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label="Nome do modelo" id="communication-template-name">
                      <Input id="communication-template-name" value={templateForm.name} maxLength={120} required
                        onChange={event => setTemplateForm(current => ({ ...current, name: event.target.value }))} />
                    </Field>
                    <Field label="Canal" id="communication-template-channel">
                      <select id="communication-template-channel" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                        value={templateForm.channel}
                        onChange={event => setTemplateForm(current => ({ ...current, channel: event.target.value as Channel }))}>
                        <option value="sms">SMS</option>
                        <option value="whatsapp">WhatsApp</option>
                      </select>
                    </Field>
                    <Field label="Finalidade" id="communication-template-purpose">
                      <select id="communication-template-purpose" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                        value={templateForm.purpose}
                        onChange={event => setTemplateForm(current => ({ ...current, purpose: event.target.value as Purpose }))}>
                        <option value="transactional">Transaccional</option>
                        <option value="marketing">Marketing</option>
                      </select>
                    </Field>
                  </div>
                  <Field label="Mensagem" id="communication-template-body">
                    <Textarea id="communication-template-body" value={templateForm.body} maxLength={4000} required
                      onChange={event => setTemplateForm(current => ({ ...current, body: event.target.value }))} />
                  </Field>
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" disabled={saving}>
                      {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                      {editingTemplateId ? 'Guardar alterações' : 'Guardar modelo'}
                    </Button>
                    {editingTemplateId && (
                      <Button type="button" variant="outline" onClick={() => {
                        setEditingTemplateId(null);
                        setTemplateForm(initialTemplateForm());
                      }}>Cancelar edição</Button>
                    )}
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="text-base">Modelos ({templates.length})</CardTitle></CardHeader>
              <CardContent>
                {loading ? <LoadingRows /> : templates.length === 0
                  ? <EmptyState text="Ainda não há modelos." />
                  : <div className="divide-y">
                    {templates.map(template => (
                      <div key={template.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-medium">{template.name}</p>
                            <Badge variant="outline">{nomeCanal(template.channel)}</Badge>
                            <Badge variant="secondary">{template.purpose === 'marketing' ? 'Marketing' : 'Transaccional'}</Badge>
                          </div>
                          <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{template.body}</p>
                        </div>
                        <div className="flex shrink-0 gap-2">
                          <Button type="button" variant="outline" size="sm" onClick={() => {
                            setEditingTemplateId(template.id);
                            setTemplateForm({
                              name: template.name,
                              channel: template.channel,
                              purpose: template.purpose,
                              body: template.body,
                            });
                          }}><Pencil className="mr-1.5 h-3.5 w-3.5" />Editar</Button>
                          <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => void removerModelo(template)}>
                            <Trash2 className="mr-1.5 h-3.5 w-3.5" />Remover
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                }
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="campaigns" className="space-y-4">
            <Card>
              <CardHeader><CardTitle className="text-base">Preparar campanha</CardTitle></CardHeader>
              <CardContent>
                <form onSubmit={guardarCampanha} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Nome da campanha" id="communication-campaign-name">
                      <Input id="communication-campaign-name" value={campaignName} maxLength={120} required
                        onChange={event => setCampaignName(event.target.value)} />
                    </Field>
                    <Field label="Canal" id="communication-campaign-channel">
                      <select id="communication-campaign-channel" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                        value={campaignChannel}
                        onChange={event => escolherCanalCampanha(event.target.value as Channel)}>
                        <option value="sms">SMS</option>
                        <option value="whatsapp">WhatsApp</option>
                      </select>
                    </Field>
                  </div>
                  <Field label="Modelo de marketing (opcional)" id="communication-campaign-template">
                    <select id="communication-campaign-template" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                      value={campaignTemplateId}
                      onChange={event => {
                        const templateId = event.target.value;
                        setCampaignTemplateId(templateId);
                        const selected = marketingTemplates.find(template => template.id === templateId);
                        if (selected) setCampaignBody(selected.body);
                      }}>
                      <option value="">Escrever nova mensagem</option>
                      {marketingTemplates.map(template => <option key={template.id} value={template.id}>{template.name}</option>)}
                    </select>
                  </Field>
                  <Field label="Mensagem da campanha" id="communication-campaign-body">
                    <Textarea id="communication-campaign-body" value={campaignBody} maxLength={4000} required
                      onChange={event => setCampaignBody(event.target.value)} />
                  </Field>
                  <fieldset className="space-y-2">
                    <legend className="text-sm font-medium">Destinatários com consentimento ({selectedContactIds.length} seleccionados)</legend>
                    {eligibleContacts.length === 0
                      ? <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                        Não há contactos com consentimento de marketing e autorização para {nomeCanal(campaignChannel)}.
                      </p>
                      : <div className="max-h-64 space-y-2 overflow-y-auto rounded-lg border p-3">
                        {eligibleContacts.map(contact => (
                          <label key={contact.id} className="flex items-center gap-2 text-sm">
                            <input type="checkbox" checked={selectedContactIds.includes(contact.id)}
                              onChange={() => alternarContactoCampanha(contact.id)} />
                            <span className="min-w-0 flex-1 truncate">{contact.name} · {contact.phone}</span>
                            <span className="text-xs text-muted-foreground">{contact.tags.join(', ')}</span>
                          </label>
                        ))}
                      </div>
                    }
                  </fieldset>
                  <div className="flex flex-wrap items-center gap-3">
                    <Button type="submit" variant="outline" disabled={saving || eligibleContacts.length === 0 || selectedContactIds.length === 0}>
                      {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
                      Guardar rascunho
                    </Button>
                    <Button type="button" disabled title="Envios activos depois da integração oficial da Ziett">
                      <Send className="mr-2 h-4 w-4" />Enviar (desactivado)
                    </Button>
                    <span className="text-xs text-muted-foreground">Não será enviada nenhuma mensagem.</span>
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="text-base">Rascunhos ({campaigns.length})</CardTitle></CardHeader>
              <CardContent>
                {loading ? <LoadingRows /> : campaigns.length === 0
                  ? <EmptyState text="Ainda não há rascunhos de campanhas." />
                  : <div className="divide-y">
                    {campaigns.map(campaign => (
                      <div key={campaign.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-medium">{campaign.name}</p>
                            <Badge variant="outline">{nomeCanal(campaign.channel)}</Badge>
                            <Badge variant="secondary">Rascunho</Badge>
                            <span className="text-xs text-muted-foreground">{campaign.recipient_count} destinatários</span>
                          </div>
                          <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{campaign.body}</p>
                        </div>
                        <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => void removerCampanha(campaign)}>
                          <Trash2 className="mr-1.5 h-3.5 w-3.5" />Remover
                        </Button>
                      </div>
                    ))}
                  </div>
                }
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  );
}

function MetricCard({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: string | number }) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-5">
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary-ink dark:text-primary-ink">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="font-display text-xl font-semibold">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function StatusLine({ title, description, ready = false }: { title: string; description: string; ready?: boolean }) {
  return (
    <div className="flex flex-col gap-1 border-b pb-3 last:border-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="font-medium">{title}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <Badge variant={ready ? 'success' : 'warning'} className="w-fit">{ready ? 'Activo' : 'Desactivado'}</Badge>
    </div>
  );
}

function Field({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

function LoadingRows() {
  return <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />A carregar…</div>;
}

function EmptyState({ text }: { text: string }) {
  return <p className="py-4 text-sm text-muted-foreground">{text}</p>;
}

export default ComunicacoesAdmin;
