import { useState, useMemo, useEffect } from "react";
import { trpc } from "@/lib/trpc";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CalendarIcon, RefreshCw, TrendingUp, Users, FileText, DollarSign, AlertCircle, Clock, Settings as SettingsIcon } from "lucide-react";
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { format, subDays, subMonths, subYears, startOfDay, endOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { Link } from "wouter";

type DateRange = {
  from: Date;
  to: Date;
};

type PeriodPreset = "week" | "month" | "year" | "custom";

export default function Dashboard() {
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>("month");
  const [customDateRange, setCustomDateRange] = useState<DateRange>({
    from: startOfDay(subMonths(new Date(), 1)),
    to: endOfDay(new Date()),
  });
  const [isFromPopoverOpen, setIsFromPopoverOpen] = useState(false);
  const [isToPopoverOpen, setIsToPopoverOpen] = useState(false);

  // Calculate date range based on preset
  const dateRange = useMemo(() => {
    const now = new Date();
    switch (periodPreset) {
      case "week":
        return {
          from: startOfDay(subDays(now, 7)),
          to: endOfDay(now),
        };
      case "month":
        return {
          from: startOfDay(subMonths(now, 1)),
          to: endOfDay(now),
        };
      case "year":
        return {
          from: startOfDay(subYears(now, 1)),
          to: endOfDay(now),
        };
      case "custom":
        return customDateRange;
      default:
        return {
          from: startOfDay(subMonths(now, 1)),
          to: endOfDay(now),
        };
    }
  }, [periodPreset, customDateRange]);

  // Format dates for API
  const startDate = format(dateRange.from, "yyyy-MM-dd");
  const endDate = format(dateRange.to, "yyyy-MM-dd");

  // Fetch metrics
  const { data: metrics, isLoading, error, refetch } = trpc.dashboard.getMetrics.useQuery(
    {
      startDate,
      endDate,
      useCache: false,
    },
    {
      refetchOnMount: true,
      refetchOnWindowFocus: false,
      staleTime: 0,
      cacheTime: 0,
    }
  );

  // Fetch chart data
  const { data: chartData, isLoading: isLoadingChart } = trpc.charts.getSalesByEventType.useQuery(
    {
      startDate,
      endDate,
    },
    {
      enabled: true, // Always enabled
      refetchOnMount: true,
      refetchOnWindowFocus: false,
      staleTime: 0,
      cacheTime: 0,
    }
  );

  // Debug log
  useEffect(() => {
    console.log('[Dashboard] chartData:', chartData);
    console.log('[Dashboard] isLoadingChart:', isLoadingChart);
    console.log('[Dashboard] startDate:', startDate, 'endDate:', endDate);
  }, [chartData, isLoadingChart, startDate, endDate]);

  const handleRefresh = () => {
    refetch();
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  // Format chart data for Recharts
  const formatChartData = (data: Record<string, Record<string, number>>) => {
    const allMonths = new Set<string>();
    Object.values(data).forEach(typeData => {
      Object.keys(typeData).forEach(month => allMonths.add(month));
    });

    const sortedMonths = Array.from(allMonths).sort();

    return sortedMonths.map(month => {
      const entry: any = { month: format(new Date(month + '-01'), 'MMM/yy', { locale: ptBR }) };
      Object.keys(data).forEach(tipo => {
        entry[tipo] = data[tipo][month] || 0;
      });
      return entry;
    });
  };

  // Get color for event type
  const getEventTypeColor = (tipo: string, index: number) => {
    const colors = [
      '#8b5cf6', // violet - Casamento
      '#ec4899', // pink - Festa de 15 anos
      '#3b82f6', // blue - Corporativo (GRANDE)
      '#10b981', // green - Empresarial (PME)
      '#f59e0b', // amber - Festas & Shows
      '#06b6d4', // cyan - Aniversário
      '#ef4444', // red - Outros
    ];
    return colors[index % colors.length];
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      <div className="container mx-auto py-8 px-4">
        {/* Header */}
        <div className="mb-8 flex items-start justify-between">
          <div>
            <h1 className="text-4xl font-bold text-slate-900 mb-2">Pipe Line Up Som e Luz</h1>
            <p className="text-slate-600">Acompanhe os principais indicadores do seu negócio</p>
          </div>
          <Link href="/settings">
            <Button variant="outline">
              <SettingsIcon className="mr-2 h-4 w-4" />
              Configurações
            </Button>
          </Link>
        </div>

        {/* Filters */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-lg">Filtros de Período</CardTitle>
            <CardDescription>Selecione o período para visualizar os dados</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-4 items-end">
              <div className="flex-1 min-w-[200px]">
                <label className="text-sm font-medium text-slate-700 mb-2 block">Período</label>
                <Select value={periodPreset} onValueChange={(value) => setPeriodPreset(value as PeriodPreset)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="week">Última Semana</SelectItem>
                    <SelectItem value="month">Último Mês</SelectItem>
                    <SelectItem value="year">Último Ano</SelectItem>
                    <SelectItem value="custom">Período Personalizado</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {periodPreset === "custom" && (
                <div className="flex gap-2">
                  <Popover open={isFromPopoverOpen} onOpenChange={setIsFromPopoverOpen}>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className={cn("justify-start text-left font-normal")}>
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {format(customDateRange.from, "dd/MM/yyyy", { locale: ptBR })}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start" sideOffset={8}>
                      <Calendar
                        mode="single"
                        selected={customDateRange.from}
                        onSelect={(date) => {
                          if (date) {
                            setCustomDateRange({ ...customDateRange, from: startOfDay(date) });
                            setIsFromPopoverOpen(false);
                          }
                        }}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>

                  <span className="flex items-center text-slate-500">até</span>

                  <Popover open={isToPopoverOpen} onOpenChange={setIsToPopoverOpen}>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className={cn("justify-start text-left font-normal")}>
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {format(customDateRange.to, "dd/MM/yyyy", { locale: ptBR })}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start" sideOffset={8}>
                      <Calendar
                        mode="single"
                        selected={customDateRange.to}
                        onSelect={(date) => {
                          if (date) {
                            setCustomDateRange({ ...customDateRange, to: endOfDay(date) });
                            setIsToPopoverOpen(false);
                          }
                        }}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                </div>
              )}

              <Button onClick={handleRefresh} variant="outline" disabled={isLoading}>
                <RefreshCw className={cn("mr-2 h-4 w-4", isLoading && "animate-spin")} />
                Atualizar
              </Button>
            </div>

            <div className="mt-4 text-sm text-slate-600">
              Exibindo dados de <strong>{format(dateRange.from, "dd/MM/yyyy", { locale: ptBR })}</strong> até{" "}
              <strong>{format(dateRange.to, "dd/MM/yyyy", { locale: ptBR })}</strong>
              {metrics?.fromCache && (
                <span className="ml-2 text-amber-600">
                  <Clock className="inline h-3 w-3 mr-1" />
                  Dados em cache
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Error State */}
        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Erro ao carregar dados: {error.message}
              <br />
              <span className="text-sm">
                Verifique se as credenciais da API estão configuradas corretamente nas configurações do projeto.
              </span>
            </AlertDescription>
          </Alert>
        )}

        {/* Metrics Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
          {/* Vendas Realizadas */}
          <MetricCard
            title="Vendas Realizadas"
            value={metrics?.vendasRealizadas}
            icon={<TrendingUp className="h-5 w-5" />}
            loading={isLoading}
            color="blue"
          />

          {/* Orçamentos Realizados */}
          <MetricCard
            title="Orçamentos Realizados"
            value={metrics?.orcamentosRealizados}
            icon={<FileText className="h-5 w-5" />}
            loading={isLoading}
            color="purple"
          />

          {/* Novos Cadastros */}
          <MetricCard
            title="Novos Cadastros"
            value={metrics?.novosCadastros}
            icon={<Users className="h-5 w-5" />}
            loading={isLoading}
            color="green"
          />

          {/* Valor Total em Vendas */}
          <MetricCard
            title="Valor Total em Vendas"
            value={formatCurrency(metrics?.valorTotalVendas || 0)}
            icon={<DollarSign className="h-5 w-5" />}
            loading={isLoading}
            color="emerald"
            isNumeric={false}
          />

          {/* Ticket Médio */}
          <MetricCard
            title="Ticket Médio"
            value={formatCurrency(metrics?.ticketMedio || 0)}
            icon={<TrendingUp className="h-5 w-5" />}
            loading={isLoading}
            color="purple"
            isNumeric={false}
          />
        </div>

        {/* Secondary Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <MetricCard
            title="Cadastros com Orçamentos"
            value={metrics?.novosCadastrosComOrcamentos}
            loading={isLoading}
            color="indigo"
            description="Novos clientes que já têm orçamentos"
          />

          <MetricCard
            title="Cadastros com Vendas"
            value={metrics?.novosCadastrosComVendas}
            loading={isLoading}
            color="cyan"
            description="Novos clientes que já compraram"
          />

          <MetricCard
            title="Orçamentos para FUP"
            value={metrics?.orcamentosFup}
            loading={isLoading}
            color="amber"
            description="Orçamentos principais para follow-up"
          />

          <FupCard
            title="Orçamentos Quentes"
            value={metrics?.orcamentosQuentes}
            loading={isLoading}
            color="rose"
            description="Orçamentos com alta chance de conversão"
            orcamentos={metrics?.orcamentosQuentesDetalhes || []}
          />
        </div>

        {/* FUP Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
          <FupCard
            title="FUP para Luciana"
            value={metrics?.orcamentosFupLuciana}
            loading={isLoading}
            color="violet"
            description="Orçamentos designados para Luciana"
            orcamentos={metrics?.fupLucianaDetalhes || []}
          />

          <FupCard
            title="FUP para Bernardo"
            value={metrics?.orcamentosFupBernardo}
            loading={isLoading}
            color="sky"
            description="Orçamentos designados para Bernardo"
            orcamentos={metrics?.fupBernardoDetalhes || []}
          />

          <FupCard
            title="Orçamentos Em Aberto"
            value={metrics?.orcamentosEmAberto}
            loading={isLoading}
            color="green"
            description="Orçamentos com situação em aberto"
            orcamentos={metrics?.orcamentosEmAbertoDetalhes || []}
          />
        </div>

        {/* Sal        {/* Sales Chart */}
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Vendas Mensais</CardTitle>
            <CardDescription>Quantidade de vendas e valor total por mês</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex items-center justify-center h-80">
                <Skeleton className="h-full w-full" />
              </div>
            ) : metrics?.vendasMensais && metrics.vendasMensais.length > 0 ? (
              <ResponsiveContainer width="100%" height={400}>
                <BarChart
                  data={metrics.vendasMensais.map((item: any) => ({
                    mes: format(new Date(item.mes + '-01'), 'MMM/yy', { locale: ptBR }),
                    quantidade: item.quantidade,
                    valor: item.valorTotal
                  }))}
                  margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="mes" />
                  <YAxis yAxisId="left" orientation="left" stroke="#3b82f6" />
                  <YAxis yAxisId="right" orientation="right" stroke="#10b981" />
                  <Tooltip 
                    formatter={(value: any, name: string) => {
                      if (name === 'valor') {
                        return [formatCurrency(Number(value)), 'Valor Total'];
                      }
                      return [value, 'Quantidade'];
                    }}
                  />
                  <Legend 
                    formatter={(value: string) => {
                      if (value === 'quantidade') return 'Quantidade de Vendas';
                      if (value === 'valor') return 'Valor Total (R$)';
                      return value;
                    }}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="quantidade"
                    fill="#3b82f6"
                    name="quantidade"
                    radius={[8, 8, 0, 0]}
                  />
                  <Bar
                    yAxisId="right"
                    dataKey="valor"
                    fill="#10b981"
                    name="valor"
                    radius={[8, 8, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-80 text-slate-500">
                Nenhum dado disponível para o período selecionado
              </div>
            )}
          </CardContent>
        </Card>

        {/* Vendas por Tipo de Evento */}
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Vendas por Tipo de Evento</CardTitle>
            <CardDescription>Quantidade e valor total por categoria de evento</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoadingChart || isLoading ? (
              <div className="flex items-center justify-center h-80">
                <Skeleton className="h-full w-full" />
              </div>
            ) : chartData && Object.keys(chartData).length > 0 ? (
              (() => {
                // Aggregate data by event type (sum all months)
                const aggregatedData = Object.entries(chartData).map(([tipo, monthData]) => {
                  const totalValue = Object.values(monthData).reduce((sum, val) => sum + val, 0);
                  const quantidade = Object.keys(monthData).length; // Count of months with sales
                  return {
                    tipo: tipo === 'Sem tipo' ? 'Sem Categoria' : tipo,
                    quantidade: Object.keys(monthData).length,
                    valorTotal: totalValue
                  };
                });

                return (
                  <ResponsiveContainer width="100%" height={400}>
                    <BarChart
                      data={aggregatedData}
                      margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="tipo" />
                      <YAxis yAxisId="left" orientation="left" stroke="#8b5cf6" />
                      <YAxis yAxisId="right" orientation="right" stroke="#f59e0b" />
                      <Tooltip 
                        formatter={(value: any, name: string) => {
                          if (name === 'valorTotal') {
                            return [formatCurrency(Number(value)), 'Valor Total'];
                          }
                          return [value, 'Meses com Vendas'];
                        }}
                      />
                      <Legend 
                        formatter={(value: string) => {
                          if (value === 'quantidade') return 'Meses com Vendas';
                          if (value === 'valorTotal') return 'Valor Total (R$)';
                          return value;
                        }}
                      />
                      <Bar
                        yAxisId="left"
                        dataKey="quantidade"
                        fill="#8b5cf6"
                        name="quantidade"
                        radius={[8, 8, 0, 0]}
                      />
                      <Bar
                        yAxisId="right"
                        dataKey="valorTotal"
                        fill="#f59e0b"
                        name="valorTotal"
                        radius={[8, 8, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                );
              })()
            ) : (
              <div className="flex items-center justify-center h-80 text-slate-500">
                Nenhum dado disponível para o período selecionado
              </div>
            )}
          </CardContent>
        </Card>

        {/* Taxa de Conversão */}
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Taxa de Conversão</CardTitle>
            <CardDescription>Percentual de orçamentos convertidos em vendas</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-32 w-full" />
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-5xl font-bold text-blue-600">
                      {metrics?.taxaConversao || 0}%
                    </div>
                    <p className="text-sm text-slate-500 mt-2">
                      {metrics?.vendasRealizadas || 0} vendas de {metrics?.orcamentosRealizados || 0} orçamentos
                    </p>
                  </div>
                  <div className="relative w-32 h-32">
                    <svg className="w-full h-full transform -rotate-90">
                      <circle
                        cx="64"
                        cy="64"
                        r="56"
                        stroke="#e2e8f0"
                        strokeWidth="12"
                        fill="none"
                      />
                      <circle
                        cx="64"
                        cy="64"
                        r="56"
                        stroke="#3b82f6"
                        strokeWidth="12"
                        fill="none"
                        strokeDasharray={`${2 * Math.PI * 56}`}
                        strokeDashoffset={`${2 * Math.PI * 56 * (1 - (metrics?.taxaConversao || 0) / 100)}`}
                        strokeLinecap="round"
                        className="transition-all duration-1000 ease-out"
                      />
                    </svg>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <TrendingUp className="h-8 w-8 text-blue-600" />
                    </div>
                  </div>
                </div>
                {/* Progress bar */}
                <div className="w-full bg-slate-200 rounded-full h-3 overflow-hidden">
                  <div 
                    className="bg-gradient-to-r from-blue-500 to-blue-600 h-full rounded-full transition-all duration-1000 ease-out"
                    style={{ width: `${Math.min(metrics?.taxaConversao || 0, 100)}%` }}
                  />
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Evolução Mensal */}
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Evolução Mensal</CardTitle>
            <CardDescription>Ticket Médio e Taxa de Conversão ao longo dos meses</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-80 w-full" />
            ) : (
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={metrics?.evolucaoMensal || []}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis 
                      dataKey="mes" 
                      tickFormatter={(value) => {
                        const [ano, mes] = value.split('-');
                        const meses = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
                        return `${meses[parseInt(mes) - 1]}/${ano.substring(2)}`;
                      }}
                    />
                    <YAxis 
                      yAxisId="left"
                      label={{ value: 'Ticket Médio (R$)', angle: -90, position: 'insideLeft' }}
                      tickFormatter={(value) => `R$ ${value.toLocaleString('pt-BR')}`}
                    />
                    <YAxis 
                      yAxisId="right" 
                      orientation="right"
                      label={{ value: 'Taxa de Conversão (%)', angle: 90, position: 'insideRight' }}
                      tickFormatter={(value) => `${value}%`}
                    />
                    <Tooltip 
                      formatter={(value: any, name: string) => {
                        if (name === 'Ticket Médio') {
                          return [`R$ ${Number(value).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, name];
                        }
                        return [`${Number(value).toFixed(2)}%`, name];
                      }}
                      labelFormatter={(label) => {
                        const [ano, mes] = label.split('-');
                        const meses = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
                        return `${meses[parseInt(mes) - 1]} de ${ano}`;
                      }}
                    />
                    <Legend />
                    <Line 
                      yAxisId="left"
                      type="monotone" 
                      dataKey="ticketMedio" 
                      name="Ticket Médio"
                      stroke="#3b82f6" 
                      strokeWidth={2}
                      dot={{ fill: '#3b82f6', r: 4 }}
                      activeDot={{ r: 6 }}
                    />
                    <Line 
                      yAxisId="right"
                      type="monotone" 
                      dataKey="taxaConversao" 
                      name="Taxa de Conversão"
                      stroke="#10b981" 
                      strokeWidth={2}
                      dot={{ fill: '#10b981', r: 4 }}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Additional Info */}
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Valor em Aberto</CardTitle>
            <CardDescription>Orçamentos principais aguardando fechamento</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-12 w-48" />
            ) : (
              <div className="text-3xl font-bold text-slate-900">
                {formatCurrency(metrics?.valorAbertoOrcamentos || 0)}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// Metric Card Component
interface MetricCardProps {
  title: string;
  value?: number | string;
  icon?: React.ReactNode;
  loading?: boolean;
  color?: "blue" | "purple" | "green" | "emerald" | "indigo" | "cyan" | "amber" | "rose";
  description?: string;
  isNumeric?: boolean;
}

function MetricCard({ title, value, icon, loading, color = "blue", description, isNumeric = true }: MetricCardProps) {
  const colorClasses = {
    blue: "bg-blue-50 text-blue-600 border-blue-200",
    purple: "bg-purple-50 text-purple-600 border-purple-200",
    green: "bg-green-50 text-green-600 border-green-200",
    emerald: "bg-emerald-50 text-emerald-600 border-emerald-200",
    indigo: "bg-indigo-50 text-indigo-600 border-indigo-200",
    cyan: "bg-cyan-50 text-cyan-600 border-cyan-200",
    amber: "bg-amber-50 text-amber-600 border-amber-200",
    rose: "bg-rose-50 text-rose-600 border-rose-200",
  };

  return (
    <Card className="border-l-4 hover:shadow-lg transition-shadow">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium text-slate-600">{title}</CardTitle>
          {icon && <div className={cn("p-2 rounded-lg", colorClasses[color])}>{icon}</div>}
        </div>
        {description && <CardDescription className="text-xs mt-1">{description}</CardDescription>}
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-8 w-24" />
        ) : (
          <div className="text-3xl font-bold text-slate-900">
            {isNumeric && typeof value === "number" ? value.toLocaleString("pt-BR") : value || "0"}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// FUP Card Component with Modal
interface FupCardProps {
  title: string;
  value?: number;
  loading?: boolean;
  color?: "violet" | "sky" | "blue" | "purple" | "green";
  description?: string;
  orcamentos: any[];
}

function FupCard({ title, value, loading, color = "violet", description, orcamentos }: FupCardProps) {
  const colorClasses = {
    violet: "bg-violet-50 text-violet-600 border-violet-200",
    sky: "bg-sky-50 text-sky-600 border-sky-200",
    blue: "bg-blue-50 text-blue-600 border-blue-200",
    purple: "bg-purple-50 text-purple-600 border-purple-200",
    green: "bg-green-50 text-green-600 border-green-200",
  };

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Card className="border-l-4 hover:shadow-lg transition-shadow cursor-pointer">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium text-slate-600">{title}</CardTitle>
              <div className={cn("p-2 rounded-lg", colorClasses[color])}>
                <Users className="h-4 w-4" />
              </div>
            </div>
            {description && <CardDescription className="text-xs mt-1">{description}</CardDescription>}
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-8 w-24" />
            ) : (
              <div className="text-3xl font-bold text-slate-900">
                {value?.toLocaleString("pt-BR") || "0"}
              </div>
            )}
          </CardContent>
        </Card>
      </DialogTrigger>
      <DialogContent className="max-w-6xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {orcamentos.length} orçamento{orcamentos.length !== 1 ? 's' : ''} encontrado{orcamentos.length !== 1 ? 's' : ''}
          </DialogDescription>
        </DialogHeader>
        
        {orcamentos.length === 0 ? (
          <div className="text-center py-8 text-slate-500">
            Nenhum orçamento encontrado para este período.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-[250px]">Cliente</TableHead>
                  <TableHead className="w-[120px]">Código</TableHead>
                  <TableHead className="text-right w-[140px]">Valor</TableHead>
                  <TableHead className="w-[140px]">Data de Entrega</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orcamentos.map((orc: any) => (
                  <TableRow 
                    key={orc.id}
                    className="cursor-pointer hover:bg-slate-50 transition-colors"
                    onClick={() => window.open(`https://gestaoclick.com/proposta/${orc.hash}`, '_blank')}
                  >
                    <TableCell className="font-medium">{orc.nome_cliente || `Cliente ${orc.cliente_id}`}</TableCell>
                    <TableCell>#{orc.id}</TableCell>
                    <TableCell className="text-right font-semibold">
                      {parseFloat(orc.valor_total || 0).toLocaleString("pt-BR", {
                        style: "currency",
                        currency: "BRL",
                      })}
                    </TableCell>
                    <TableCell>
                      {(() => {
                        if (!orc.previsao_entrega) return "-";
                        try {
                          const date = new Date(orc.previsao_entrega);
                          if (isNaN(date.getTime())) return "-";
                          return format(date, "dd/MM/yyyy", { locale: ptBR });
                        } catch {
                          return "-";
                        }
                      })()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        
        {orcamentos.length > 0 && (
          <div className="mt-4 pt-4 border-t">
            <div className="flex justify-between items-center">
              <span className="text-sm font-medium text-slate-600">Total:</span>
              <span className="text-lg font-bold text-slate-900">
                {orcamentos.reduce((sum, orc) => sum + parseFloat(orc.valor_total || 0), 0).toLocaleString("pt-BR", {
                  style: "currency",
                  currency: "BRL",
                })}
              </span>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
