import { useState, useEffect } from "react";
import { trpc } from "@/lib/trpc";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, XCircle, Loader2, Settings as SettingsIcon, ArrowLeft, Save } from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";

export default function Settings() {
  const [testResult, setTestResult] = useState<any>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    accessKey: "",
    secretKey: "",
    apiUrl: "https://api.beteltecnologia.com",
  });

  // Fetch current credentials
  const { data: credentials, refetch: refetchCredentials } = trpc.settings.getApiCredentials.useQuery();

  // Save credentials mutation
  const saveCredentialsMutation = trpc.settings.saveApiCredentials.useMutation({
    onSuccess: () => {
      toast.success("Credenciais salvas com sucesso!");
      refetchCredentials();
    },
    onError: (error) => {
      toast.error(error.message || "Erro ao salvar credenciais");
    },
  });

  // Test connection mutation
  const testConnection = trpc.dashboard.testConnection.useQuery(undefined, {
    enabled: false,
  });

  useEffect(() => {
    if (credentials) {
      setFormData({
        accessKey: "",
        secretKey: "",
        apiUrl: credentials.apiUrl || "https://api.beteltecnologia.com",
      });
    }
  }, [credentials]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSaveCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.accessKey.trim() || !formData.secretKey.trim()) {
      toast.error("Access Key e Secret Key são obrigatórios");
      return;
    }

    setIsLoading(true);
    try {
      await saveCredentialsMutation.mutateAsync({
        accessKey: formData.accessKey,
        secretKey: formData.secretKey,
        apiUrl: formData.apiUrl || undefined,
      });
      
      // Clear the form
      setFormData({
        accessKey: "",
        secretKey: "",
        apiUrl: formData.apiUrl,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResult(null);
    
    try {
      const result = await testConnection.refetch();
      setTestResult(result.data);
    } catch (error) {
      setTestResult({
        success: false,
        message: error instanceof Error ? error.message : "Erro desconhecido",
      });
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      <div className="container mx-auto py-8 px-4 max-w-4xl">
        {/* Header */}
        <div className="mb-8">
          <Link href="/">
            <Button variant="ghost" className="mb-4">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Voltar ao Dashboard
            </Button>
          </Link>
          <div className="flex items-center gap-3 mb-2">
            <SettingsIcon className="h-8 w-8 text-slate-700" />
            <h1 className="text-4xl font-bold text-slate-900">Configurações</h1>
          </div>
          <p className="text-slate-600">Gerencie as credenciais da integração com o Gestão Click</p>
        </div>

        {/* API Credentials Form */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Credenciais da API</CardTitle>
            <CardDescription>
              Insira suas credenciais de acesso ao Gestão Click
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveCredentials} className="space-y-4">
              <div>
                <label className="text-sm font-medium text-slate-700 mb-2 block">
                  Access Key *
                </label>
                <Input
                  type="password"
                  name="accessKey"
                  placeholder="Cole sua Access Key aqui"
                  value={formData.accessKey}
                  onChange={handleInputChange}
                  required
                />
                <p className="text-xs text-slate-500 mt-1">
                  Gerada na página de tokens do Gestão Click
                </p>
              </div>

              <div>
                <label className="text-sm font-medium text-slate-700 mb-2 block">
                  Secret Key *
                </label>
                <Input
                  type="password"
                  name="secretKey"
                  placeholder="Cole sua Secret Key aqui"
                  value={formData.secretKey}
                  onChange={handleInputChange}
                  required
                />
                <p className="text-xs text-slate-500 mt-1">
                  Gerada na página de tokens do Gestão Click
                </p>
              </div>

              <div>
                <label className="text-sm font-medium text-slate-700 mb-2 block">
                  URL da API (opcional)
                </label>
                <Input
                  type="text"
                  name="apiUrl"
                  placeholder="https://api.beteltecnologia.com"
                  value={formData.apiUrl}
                  onChange={handleInputChange}
                />
                <p className="text-xs text-slate-500 mt-1">
                  Deixe em branco para usar o padrão
                </p>
              </div>

              {credentials?.hasCredentials && (
                <Alert>
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  <AlertDescription>
                    Credenciais já configuradas. Insira novos valores para atualizar.
                  </AlertDescription>
                </Alert>
              )}

              <Button type="submit" disabled={isLoading || saveCredentialsMutation.isPending} className="w-full">
                {isLoading || saveCredentialsMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Salvando...
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" />
                    Salvar Credenciais
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Connection Test */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Teste de Conexão</CardTitle>
            <CardDescription>Verifique se a conexão com a API do Gestão Click está funcionando</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button onClick={handleTestConnection} disabled={isTesting} className="w-full md:w-auto">
              {isTesting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Testando conexão...
                </>
              ) : (
                "Testar Conexão"
              )}
            </Button>

            {testResult && (
              <Alert variant={testResult.success ? "default" : "destructive"}>
                <div className="flex items-start gap-3">
                  {testResult.success ? (
                    <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5" />
                  ) : (
                    <XCircle className="h-5 w-5 mt-0.5" />
                  )}
                  <div className="flex-1">
                    <AlertTitle className="mb-2">
                      {testResult.success ? "Conexão bem-sucedida! ✅" : "Falha na conexão ❌"}
                    </AlertTitle>
                    <AlertDescription>
                      <p className="mb-2">{testResult.message}</p>
                      {testResult.data && (
                        <details className="mt-3">
                          <summary className="cursor-pointer text-sm font-medium mb-2">Ver detalhes da resposta</summary>
                          <pre className="text-xs bg-slate-100 p-3 rounded overflow-auto max-h-64">
                            {JSON.stringify(testResult.data, null, 2)}
                          </pre>
                        </details>
                      )}
                      {testResult.error && (
                        <details className="mt-3">
                          <summary className="cursor-pointer text-sm font-medium mb-2">Ver erro técnico</summary>
                          <pre className="text-xs bg-red-50 p-3 rounded overflow-auto max-h-64">
                            {JSON.stringify(testResult.error, null, 2)}
                          </pre>
                        </details>
                      )}
                    </AlertDescription>
                  </div>
                </div>
              </Alert>
            )}

            {!testResult && !isTesting && (
              <Alert>
                <AlertDescription>
                  <p className="mb-2">O teste de conexão irá verificar:</p>
                  <ul className="list-disc list-inside space-y-1 text-sm">
                    <li>Se as credenciais estão configuradas corretamente</li>
                    <li>Se a URL da API está acessível</li>
                    <li>Se o formato de autenticação está correto</li>
                  </ul>
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>

        {/* Status */}
        <Card>
          <CardHeader>
            <CardTitle>Status das Credenciais</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Access Key</span>
              <Badge variant={credentials?.hasCredentials ? "default" : "secondary"}>
                {credentials?.hasCredentials ? "✓ Configurada" : "Não configurada"}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Secret Key</span>
              <Badge variant={credentials?.hasCredentials ? "default" : "secondary"}>
                {credentials?.hasCredentials ? "✓ Configurada" : "Não configurada"}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">URL da API</span>
              <code className="text-xs bg-slate-100 px-2 py-1 rounded">{credentials?.apiUrl}</code>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
