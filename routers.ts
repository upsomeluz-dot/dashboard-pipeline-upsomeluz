import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { z } from "zod";
import * as gestaoclick from "./gestaoclick";
import { getCachedApiResponse, setCachedApiResponse, getApiCredentials } from "./db";

export const appRouter = router({
    // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  debug: router({
    getOrcamento: publicProcedure
      .input(z.object({ id: z.string() }))
      .query(async ({ input }) => {
        const response = await gestaoclick.getOrcamentoById(input.id);
        console.log('[DEBUG] Or\u00e7amento completo:', JSON.stringify(response.data, null, 2));
        return response.data;
      }),
    getVenda: publicProcedure
      .input(z.object({ id: z.string() }))
      .query(async ({ input }) => {
        const response = await gestaoclick.getVendaById(input.id);
        console.log('[DEBUG] Venda completa:', JSON.stringify(response.data, null, 2));
        return response.data;
      }),
  }),

  charts: router({
    getSalesByEventType: publicProcedure
      .input(
        z.object({
          startDate: z.string(),
          endDate: z.string(),
        })
      )
      .query(async ({ input }) => {
        const { startDate, endDate } = input;

        // Fetch all sales
        const vendasResponse = await gestaoclick.getVendas({
          dataInicio: startDate,
          dataFim: endDate,
        });

        const vendas = vendasResponse.data || [];
        console.log('[getSalesByEventType] Total vendas:', vendas.length);

        // Group sales by event type and date
        const salesByType: Record<string, { date: string; value: number }[]> = {};

        // Fetch detailed info for each sale to get event type from orcamento
        for (const venda of vendas) {
          try {
            // Get orcamento_id from venda
            const orcamentoId = venda.orcamento_id || venda.proposta_id;
            
            if (!orcamentoId) {
              console.log('[getSalesByEventType] Venda', venda.id, 'sem orcamento_id');
              continue;
            }

            // Fetch orcamento details
            const orcamento = await gestaoclick.getOrcamentoById(String(orcamentoId));
            const atributos = orcamento.data?.atributos || [];

            // Find event type attribute
            let tipoEvento = 'Sem tipo';
            for (const item of atributos) {
              if (item.atributo?.descricao === 'Tipo de evento') {
                tipoEvento = item.atributo.conteudo || 'Sem tipo';
                break;
              }
            }
            
            console.log('[getSalesByEventType] Venda', venda.id, '- Orçamento', orcamentoId, '- Tipo:', tipoEvento);

            const date = venda.data || venda.data_venda || startDate;
            const value = parseFloat(venda.valor_total || 0);

            if (!salesByType[tipoEvento]) {
              salesByType[tipoEvento] = [];
            }

            salesByType[tipoEvento].push({ date, value });
          } catch (error) {
            console.error('[getSalesByEventType] Erro ao buscar venda', venda.id, ':', error);
          }
        }

        // Aggregate by month
        const aggregated: Record<string, Record<string, number>> = {};

        for (const [tipo, sales] of Object.entries(salesByType)) {
          aggregated[tipo] = {};

          for (const sale of sales) {
            const month = sale.date.substring(0, 7); // YYYY-MM
            if (!aggregated[tipo][month]) {
              aggregated[tipo][month] = 0;
            }
            aggregated[tipo][month] += sale.value;
          }
        }

        console.log('[getSalesByEventType] Tipos encontrados:', Object.keys(aggregated));

        return aggregated;
      }),
  }),

  settings: router({
    saveApiCredentials: publicProcedure
      .input(
        z.object({
          accessKey: z.string().min(1, "Access Key is required"),
          secretKey: z.string().min(1, "Secret Key is required"),
          apiUrl: z.string().optional(),
        })
      )
      .mutation(async ({ input }) => {
        try {
          console.log('[saveApiCredentials] Saving credentials...');
          console.log('[saveApiCredentials] Input:', { ...input, accessKey: '***', secretKey: '***' });
          const { setApiCredentials } = await import("./db");
          await setApiCredentials(input.accessKey, input.secretKey, input.apiUrl);
          console.log('[saveApiCredentials] Credentials saved successfully!');
          return {
            success: true,
            message: "Credenciais salvas com sucesso",
          };
        } catch (error) {
          console.error('[saveApiCredentials] Error:', error);
          throw new Error(
            error instanceof Error ? error.message : "Failed to save credentials"
          );
        }
      }),

    getApiCredentials: publicProcedure.query(async () => {
      try {
        const credentials = await getApiCredentials();
        return {
          accessKey: credentials.accessKey ? "••••••••" : null,
          secretKey: credentials.secretKey ? "••••••••" : null,
          apiUrl: credentials.apiUrl,
          hasCredentials: !!(credentials.accessKey && credentials.secretKey),
        };
      } catch (error) {
        return {
          accessKey: null,
          secretKey: null,
          apiUrl: "https://api.beteltecnologia.com",
          hasCredentials: false,
        };
      }
    }),
  }),

  dashboard: router({
    // Test API connection
    testConnection: publicProcedure.query(async () => {
      return await gestaoclick.testConnection();
    }),

    // Get dashboard metrics
    getMetrics: publicProcedure
      .input(
        z.object({
          startDate: z.string().optional(),
          endDate: z.string().optional(),
          useCache: z.boolean().default(true),
        })
      )
      .query(async ({ input }) => {
        const { startDate, endDate, useCache } = input;

        // Generate cache key based on date range
        const cacheEndpoint = 'dashboard.getMetrics';
        const cacheParams = `${startDate || 'all'}_${endDate || 'all'}`;

        // Try to get cached data
        console.log('[getMetrics] useCache:', useCache);
        if (useCache) {
          console.log('[getMetrics] Tentando buscar do cache...');
          const cached = await getCachedApiResponse(cacheEndpoint, cacheParams);
          if (cached) {
            console.log('[getMetrics] ✅ Dados encontrados no cache! Retornando sem chamar API.');
            return { ...cached, fromCache: true };
          }
        }

        try {
          // Fetch data from API
          const params = {
            dataInicio: startDate,
            dataFim: endDate,
          };

          console.log('[getMetrics] Chamando Promise.all para buscar vendas, orçamentos e clientes...');
          const [vendasResponse, orcamentosResponse, clientesResponse] = await Promise.all([
            gestaoclick.getVendas(params),
            gestaoclick.getOrcamentos(params),
            gestaoclick.getClientes(params),
          ]);

          // Process and calculate metrics
          const vendas = Array.isArray(vendasResponse.data) ? vendasResponse.data : [];
          const orcamentos = Array.isArray(orcamentosResponse.data) ? orcamentosResponse.data : [];
          const clientes = Array.isArray(clientesResponse.data) ? clientesResponse.data : [];

          // Log exemplo de orçamento para ver todos os campos
          if (orcamentos.length > 0) {
            console.log('[getMetrics] === EXEMPLO DE OR\u00c7AMENTO (primeiro) ===');
            console.log(JSON.stringify(orcamentos[0], null, 2));
          }

          // Calculate total sales value
          const valorTotalVendas = vendas.reduce((sum: number, venda: any) => {
            const valor = parseFloat(venda.valor_total || 0);
            return sum + (isNaN(valor) ? 0 : valor);
          }, 0);

          // Calculate open budget value (sum of all budgets for now)
          // TODO: Optimize to filter only "Principal" budgets without fetching each one individually
          console.log('[getMetrics] Calculando valor em aberto de todos os orçamentos...');
          const valorAbertoOrcamentos = orcamentos.reduce((sum: number, orc: any) => {
            const valor = parseFloat(orc.valor_total || 0);
            return sum + (isNaN(valor) ? 0 : valor);
          }, 0);
          console.log('[getMetrics] Valor total em aberto:', valorAbertoOrcamentos);

          // Identify hot budgets based on "Temperatura" custom field
          console.log('[getMetrics] Buscando orçamentos quentes pelo campo Temperatura...');
          const orcamentosQuentesDetalhes: any[] = [];
          
          // Check each budget for "Temperatura" = "Quente" in atributos
          for (const orcamento of orcamentos) {
            try {
              // Check if atributos exist in the orcamento object
              const atributos = orcamento.atributos || [];
              
              // Look for Temperatura attribute
              const temperaturaAttr = atributos.find((item: any) => 
                item.atributo?.descricao === 'Temperatura'
              );
              
              if (temperaturaAttr?.atributo?.conteudo === 'Quente') {
                orcamentosQuentesDetalhes.push(orcamento);
              }
            } catch (error) {
              console.error('[getMetrics] Erro ao verificar temperatura do orçamento', orcamento.id, ':', error);
            }
          }
          
          const orcamentosQuentes = orcamentosQuentesDetalhes.length;
          console.log('[getMetrics] Total orçamentos quentes encontrados:', orcamentosQuentes);

          // Identify budgets for follow-up (older than 7 days, still open)
          // Use endDate from filter if provided, otherwise use current date
          const dataReferencia = endDate ? new Date(endDate) : new Date();
          const orcamentosFup = orcamentos.filter((orcamento: any) => {
            const data = new Date(orcamento.data || new Date());
            const diasAntigos = (dataReferencia.getTime() - data.getTime()) / (1000 * 60 * 60 * 24);
            return diasAntigos > 7;
          }).length;

          // FUP para Luciana (situações: 8405319, 8423477, 8423478)
          const situacoesLuciana = ['8405319', '8423477', '8423478'];
          console.log('[getMetrics] Total orçamentos:', orcamentos.length);
          console.log('[getMetrics] Buscando FUP Luciana com situações:', situacoesLuciana);
          const orcamentosLucianaDetalhados = orcamentos.filter((orcamento: any) => {
            const situacaoId = String(orcamento.situacao_id || '');
            const match = situacoesLuciana.includes(situacaoId);
            if (match) {
              console.log('[getMetrics] FUP Luciana encontrado:', orcamento.id, 'situação:', situacaoId);
            }
            return match;
          });
          const orcamentosFupLuciana = orcamentosLucianaDetalhados.length;
          console.log('[getMetrics] Total FUP Luciana:', orcamentosFupLuciana);

          // FUP para Bernardo (situações: 8410077, 8423479, 8423480)
          const situacoesBernardo = ['8410077', '8423479', '8423480'];
          console.log('[getMetrics] Buscando FUP Bernardo com situações:', situacoesBernardo);
          const orcamentosBernardoDetalhados = orcamentos.filter((orcamento: any) => {
            const situacaoId = String(orcamento.situacao_id || '');
            const match = situacoesBernardo.includes(situacaoId);
            if (match) {
              console.log('[getMetrics] FUP Bernardo encontrado:', orcamento.id, 'situação:', situacaoId);
            }
            return match;
          });
          const orcamentosFupBernardo = orcamentosBernardoDetalhados.length;
          console.log('[getMetrics] Total FUP Bernardo:', orcamentosFupBernardo);

          // Orçamentos Em Aberto (situação: 3940476)
          const situacaoEmAberto = '3940476';
          console.log('[getMetrics] Buscando orçamentos em aberto com situação:', situacaoEmAberto);
          const orcamentosEmAbertoDetalhados = orcamentos.filter((orcamento: any) => {
            const situacaoId = String(orcamento.situacao_id || '');
            const match = situacaoId === situacaoEmAberto;
            if (match) {
              console.log('[getMetrics] Orçamento em aberto encontrado:', orcamento.id, 'situação:', situacaoId);
            }
            return match;
          });
          const orcamentosEmAberto = orcamentosEmAbertoDetalhados.length;
          console.log('[getMetrics] Total orçamentos em aberto:', orcamentosEmAberto);

          // Get customer IDs from sales and budgets
          const clienteIdsComVendas = new Set(vendas.map((v: any) => v.cliente_id));
          const clienteIdsComOrcamentos = new Set(orcamentos.map((o: any) => o.cliente_id));

          // Count new customers with budgets and sales
          const novosCadastrosComOrcamentos = clientes.filter((cliente: any) => 
            clienteIdsComOrcamentos.has(cliente.id)
          ).length;

          const novosCadastrosComVendas = clientes.filter((cliente: any) => 
            clienteIdsComVendas.has(cliente.id)
          ).length;

          // Calculate conversion rate and ticket médio
          const taxaConversao = orcamentos.length > 0 ? (vendas.length / orcamentos.length) * 100 : 0;
          const ticketMedio = vendas.length > 0 ? valorTotalVendas / vendas.length : 0;
          console.log('[getMetrics] Ticket médio:', ticketMedio);

          // Group sales and orcamentos by month for evolution metrics
          const dadosPorMes: any = {};
          
          // Process vendas
          vendas.forEach((venda: any) => {
            const data = new Date(venda.data || new Date());
            const mesAno = `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}`;
            
            if (!dadosPorMes[mesAno]) {
              dadosPorMes[mesAno] = {
                mes: mesAno,
                quantidadeVendas: 0,
                valorTotalVendas: 0,
                quantidadeOrcamentos: 0
              };
            }
            
            dadosPorMes[mesAno].quantidadeVendas++;
            dadosPorMes[mesAno].valorTotalVendas += parseFloat(venda.valor_total || 0);
          });
          
          // Process orcamentos
          orcamentos.forEach((orc: any) => {
            const data = new Date(orc.data || new Date());
            const mesAno = `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}`;
            
            if (!dadosPorMes[mesAno]) {
              dadosPorMes[mesAno] = {
                mes: mesAno,
                quantidadeVendas: 0,
                valorTotalVendas: 0,
                quantidadeOrcamentos: 0
              };
            }
            
            dadosPorMes[mesAno].quantidadeOrcamentos++;
          });
          
          // Calculate metrics for each month
          const evolucaoMensal = Object.values(dadosPorMes).map((mes: any) => ({
            mes: mes.mes,
            ticketMedio: mes.quantidadeVendas > 0 ? mes.valorTotalVendas / mes.quantidadeVendas : 0,
            taxaConversao: mes.quantidadeOrcamentos > 0 ? (mes.quantidadeVendas / mes.quantidadeOrcamentos) * 100 : 0
          })).sort((a: any, b: any) => a.mes.localeCompare(b.mes));
          
          // Vendas mensais (for existing chart)
          const vendasMensais = Object.values(dadosPorMes).map((mes: any) => ({
            mes: mes.mes,
            quantidade: mes.quantidadeVendas,
            valorTotal: mes.valorTotalVendas
          })).sort((a: any, b: any) => a.mes.localeCompare(b.mes));

          // Group sales by event type (from corresponding orcamentos)
          console.log('[getMetrics] Agrupando vendas por tipo de evento...');
          const vendasPorTipo = vendas.reduce((acc: any, venda: any) => {
            // Find corresponding orcamento by orcamento_id
            let tipoEvento = 'Sem Categoria';
            
            if (venda.orcamento_id) {
              const orcamento = orcamentos.find((orc: any) => orc.id === venda.orcamento_id);
              
              if (orcamento && orcamento.atributos && Array.isArray(orcamento.atributos)) {
                const tipoAtributo = orcamento.atributos.find((item: any) => 
                  item.atributo?.descricao === 'Tipo de evento'
                );
                if (tipoAtributo?.atributo?.conteudo) {
                  tipoEvento = tipoAtributo.atributo.conteudo;
                }
              }
            }
            
            if (!acc[tipoEvento]) {
              acc[tipoEvento] = {
                tipo: tipoEvento,
                quantidade: 0,
                valorTotal: 0
              };
            }
            
            acc[tipoEvento].quantidade++;
            acc[tipoEvento].valorTotal += parseFloat(venda.valor_total || 0);
            
            return acc;
          }, {});

          const vendasPorTipoEvento = Object.values(vendasPorTipo).sort((a: any, b: any) => 
            b.quantidade - a.quantidade
          );
          console.log('[getMetrics] Vendas por tipo de evento:', vendasPorTipoEvento);

          const metrics = {
            vendasRealizadas: vendas.length,
            orcamentosRealizados: orcamentos.length,
            novosCadastros: clientes.length,
            valorTotalVendas,
            valorAbertoOrcamentos,
            taxaConversao: Number(taxaConversao.toFixed(2)),
            ticketMedio: Number(ticketMedio.toFixed(2)),
            vendasMensais,
            evolucaoMensal,
            vendasPorTipoEvento,
            orcamentosQuentes,
            orcamentosQuentesDetalhes,
            orcamentosFup,
            orcamentosFupLuciana,
            orcamentosFupBernardo,
            novosCadastrosComOrcamentos,
            novosCadastrosComVendas,
            rawData: {
              vendas,
              orcamentos,
              clientes,
            },
            fupLucianaDetalhes: orcamentosLucianaDetalhados,
            fupBernardoDetalhes: orcamentosBernardoDetalhados,
            orcamentosEmAberto,
            orcamentosEmAbertoDetalhes: orcamentosEmAbertoDetalhados,
          };

          // Cache the results for 5 minutes
          // TODO: Fix cache implementation
          // await setCachedApiResponse(cacheEndpoint, cacheParams, metrics);

          console.log('[getMetrics] ✅ Retornando métricas:', {
            vendas: metrics.vendasRealizadas,
            orcamentos: metrics.orcamentosRealizados,
            fupLuciana: metrics.orcamentosFupLuciana,
            fupBernardo: metrics.orcamentosFupBernardo,
            emAberto: metrics.orcamentosEmAberto
          });
          return { ...metrics, fromCache: false };
        } catch (error) {
          throw new Error(
            error instanceof Error ? error.message : 'Failed to fetch metrics from Gestão Click API'
          );
        }
      }),

    // Get sales data
    getVendas: publicProcedure
      .input(
        z.object({
          startDate: z.string().optional(),
          endDate: z.string().optional(),
          page: z.number().default(1),
          limit: z.number().default(50),
        })
      )
      .query(async ({ input }) => {
        const { startDate, endDate, page, limit } = input;
        return await gestaoclick.getVendas({
          dataInicio: startDate,
          dataFim: endDate,
          page,
          limit,
        });
      }),

    // Get quotes data
    getOrcamentos: publicProcedure
      .input(
        z.object({
          startDate: z.string().optional(),
          endDate: z.string().optional(),
          status: z.string().optional(),
          page: z.number().default(1),
          limit: z.number().default(50),
        })
      )
      .query(async ({ input }) => {
        const { startDate, endDate, status, page, limit } = input;
        return await gestaoclick.getOrcamentos({
          dataInicio: startDate,
          dataFim: endDate,
          status,
          page,
          limit,
        });
      }),

    // Get customers data
    getClientes: publicProcedure
      .input(
        z.object({
          startDate: z.string().optional(),
          endDate: z.string().optional(),
          page: z.number().default(1),
          limit: z.number().default(50),
        })
      )
      .query(async ({ input }) => {
        const { startDate, endDate, page, limit } = input;
        return await gestaoclick.getClientes({
          dataInicio: startDate,
          dataFim: endDate,
          page,
          limit,
        });
      }),
  }),
});

export type AppRouter = typeof appRouter;
