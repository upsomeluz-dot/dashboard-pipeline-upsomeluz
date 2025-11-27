/**
 * Gestão Click API Integration
 * 
 * This module provides methods to interact with the Gestão Click ERP API
 */

import { ENV } from './_core/env';
import { getApiCredentials } from './db';

const API_BASE_URL = ENV.gestaoClickApiUrl || 'https://api.beteltecnologia.com';
const ACCESS_KEY = ENV.gestaoClickAccessKey;
const SECRET_KEY = ENV.gestaoClickSecretKey;

interface GestaoClickResponse<T = any> {
  code: number;
  status: 'success' | 'error';
  message: string;
  meta: any[];
  redirect?: string;
  data: T;
}

interface GestaoClickError {
  erro: string;
  mensagem: string;
}

/**
 * Make a request to the Gestão Click API
 */
async function makeRequest<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<GestaoClickResponse<T>> {
  // Try to get credentials from database first, fall back to env vars
  let accessKey = ACCESS_KEY;
  let secretKey = SECRET_KEY;
  let apiUrl = API_BASE_URL;

  try {
    const dbCredentials = await getApiCredentials();
    if (dbCredentials.accessKey && dbCredentials.secretKey) {
      accessKey = dbCredentials.accessKey;
      secretKey = dbCredentials.secretKey;
      apiUrl = dbCredentials.apiUrl;
    }
  } catch (error) {
    // If database fails, use env vars
    console.warn('Failed to load credentials from database, using environment variables');
  }

  if (!accessKey || !secretKey) {
    throw new Error('Gestão Click API credentials not configured');
  }

  // Correct authentication method according to Gestão Click API documentation
  const authHeaders = {
    'access-token': accessKey,
    'secret-access-token': secretKey,
    'Content-Type': 'application/json',
  };

  try {
    const url = `${apiUrl}${endpoint}`;
    const response = await fetch(url, {
      ...options,
      headers: {
        ...authHeaders,
        ...options.headers,
      },
    });

    const data: GestaoClickResponse<T> = await response.json();

    // If error status, throw
    if (data.status === 'error') {
      throw new Error(data.message || 'API request failed');
    }

    return data;
  } catch (error) {
    throw error instanceof Error ? error : new Error('Failed to connect to Gestão Click API');
  }
}

/**
 * Get sales data (vendas)
 * Automatically fetches all pages to get complete data
 */
export async function getVendas(params?: {
  dataInicio?: string;
  dataFim?: string;
  status?: string;
  page?: number;
  limit?: number;
  includeCancelled?: boolean;
}) {
  console.log('[getVendas] ===== FUNÇÃO CHAMADA =====');
  console.log('[getVendas] Params:', JSON.stringify(params));
  
  // If page is specified, return single page (for backwards compatibility)
  if (params?.page) {
    const queryParams = new URLSearchParams();
    if (params?.dataInicio) queryParams.append('data_inicio', params.dataInicio);
    if (params?.dataFim) queryParams.append('data_fim', params.dataFim);
    if (params?.status) queryParams.append('status', params.status);
    queryParams.append('pagina', params.page.toString());
    if (params?.limit) queryParams.append('limit', params.limit.toString());

    const endpoint = `/vendas${queryParams.toString() ? `?${queryParams}` : ''}`;
    return makeRequest(endpoint);
  }

  // Fetch all pages automatically
  let allVendas: any[] = [];
  let currentPage = 1;

  console.log('[getVendas] Fetching all pages with pagination...');

  while (true) {
    const queryParams = new URLSearchParams();
    if (params?.dataInicio) queryParams.append('data_inicio', params.dataInicio);
    if (params?.dataFim) queryParams.append('data_fim', params.dataFim);
    if (params?.status) queryParams.append('status', params.status);
    queryParams.append('pagina', currentPage.toString());

    const endpoint = `/vendas${queryParams.toString() ? `?${queryParams}` : ''}`;
    console.log(`[getVendas] Fetching page ${currentPage}...`);
    
    const response = await makeRequest(endpoint);
    const vendas = response.data || [];
    const meta = response.meta;
    
    console.log(`[getVendas] Page ${currentPage}: ${vendas.length} vendas`);
    console.log(`[getVendas] Meta:`, JSON.stringify(meta));
    allVendas.push(...vendas);

    // Check if there's a next page using the meta information
    if (!meta || !meta.proxima_pagina) {
      console.log(`[getVendas] No more pages. Total: ${allVendas.length} vendas`);
      break;
    }

    currentPage = meta.proxima_pagina;

    // Safety limit to prevent infinite loops
    if (currentPage > 50) {
      console.warn('[getVendas] Reached maximum page limit (50)');
      break;
    }
  }

  // Now create response object with all vendas
  const response = {
    code: 200,
    status: 'success' as const,
    message: 'Success',
    meta: [],
    data: allVendas,
  };
  
  // The API filters out cancelled sales by default when using date filters
  // We can fetch them separately and combine if requested
  if (params?.dataInicio && params?.dataFim && params?.includeCancelled) {
    try {
      console.log('[getVendas] Fetching cancelled sales for period:', params.dataInicio, 'to', params.dataFim);
      
      // Fetch cancelled sales separately
      const cancelledParams = new URLSearchParams();
      cancelledParams.append('data_inicio', params.dataInicio);
      cancelledParams.append('data_fim', params.dataFim);
      cancelledParams.append('situacao_id', '3940475'); // ID for "Cancelada"
      if (params?.limit) cancelledParams.append('limit', params.limit.toString());
      
      const cancelledEndpoint = `/vendas?${cancelledParams.toString()}`;
      console.log('[getVendas] Cancelled endpoint:', cancelledEndpoint);
      
      const cancelledResponse = await makeRequest(cancelledEndpoint);
      console.log('[getVendas] Cancelled sales found:', cancelledResponse.data?.length || 0);
      
      // Combine both results
      if (cancelledResponse.data && Array.isArray(cancelledResponse.data) && cancelledResponse.data.length > 0) {
        console.log('[getVendas] Combining', response.data.length, 'normal sales with', cancelledResponse.data.length, 'cancelled sales');
        response.data = [...response.data, ...cancelledResponse.data];
        
        // Update meta information
        if (response.meta && cancelledResponse.meta) {
          response.meta.total_registros = (response.meta.total_registros || 0) + (cancelledResponse.meta.total_registros || 0);
        }
        console.log('[getVendas] Total sales after combining:', response.data.length);
      } else {
        console.log('[getVendas] No cancelled sales found for this period');
      }
    } catch (error) {
      // If fetching cancelled sales fails, just return the normal results
      console.error('[getVendas] Failed to fetch cancelled sales:', error);
    }
  }
  
  return response;
}

/**
 * Get quotes data (orçamentos)
 * Automatically fetches all pages to get complete data
 */
export async function getOrcamentos(params?: {
  dataInicio?: string;
  dataFim?: string;
  status?: string;
  page?: number;
  limit?: number;
}) {
  // If page is specified, return single page (for backwards compatibility)
  if (params?.page) {
    const queryParams = new URLSearchParams();
    if (params?.dataInicio) queryParams.append('data_inicio', params.dataInicio);
    if (params?.dataFim) queryParams.append('data_fim', params.dataFim);
    if (params?.status) queryParams.append('status', params.status);
    queryParams.append('page', params.page.toString());
    if (params?.limit) queryParams.append('limite_por_pagina', params.limit.toString());

    const endpoint = `/orcamentos${queryParams.toString() ? `?${queryParams}` : ''}`;
    return makeRequest(endpoint);
  }

  // Fetch all pages automatically
  let allOrcamentos: any[] = [];
  let currentPage = 1;

  console.log('[getOrcamentos] Fetching all pages with pagination...');

  while (true) {
    const queryParams = new URLSearchParams();
    if (params?.dataInicio) queryParams.append('data_inicio', params.dataInicio);
    if (params?.dataFim) queryParams.append('data_fim', params.dataFim);
    if (params?.status) queryParams.append('status', params.status);
    queryParams.append('pagina', currentPage.toString());

    const endpoint = `/orcamentos${queryParams.toString() ? `?${queryParams}` : ''}`;
    console.log(`[getOrcamentos] Fetching page ${currentPage}...`);
    
    const response = await makeRequest(endpoint);
    const orcamentos = response.data || [];
    const meta = response.meta;
    
    console.log(`[getOrcamentos] Page ${currentPage}: ${orcamentos.length} orçamentos`);
    console.log(`[getOrcamentos] Meta:`, JSON.stringify(meta));
    allOrcamentos.push(...orcamentos);

    // Check if there's a next page using the meta information
    if (!meta || !meta.proxima_pagina) {
      console.log(`[getOrcamentos] No more pages. Total: ${allOrcamentos.length} orçamentos`);
      break;
    }

    currentPage = meta.proxima_pagina;

    // Safety limit to prevent infinite loops
    if (currentPage > 50) {
      console.warn('[getOrcamentos] Reached maximum page limit (50)');
      break;
    }
  }

  // Return in the same format as the original function
  return {
    code: 200,
    status: 'success' as const,
    message: 'Success',
    meta: [],
    data: allOrcamentos,
  };
}

/**
 * Get a single orcamento by ID
 */
export async function getOrcamentoById(id: string) {
  const endpoint = `/orcamentos/${id}`;
  return makeRequest(endpoint);
}

/**
 * Get a single venda by ID
 */
export async function getVendaById(id: string) {
  const endpoint = `/vendas/${id}`;
  return makeRequest(endpoint);
}

/**
 * Get clients data
 * Automatically fetches all pages to get complete data
 */
export async function getClientes(params?: {
  dataInicio?: string;
  dataFim?: string;
  page?: number;
  limit?: number;
}) {
  // If page is specified, return single page (for backwards compatibility)
  if (params?.page) {
    const queryParams = new URLSearchParams();
    if (params?.dataInicio) queryParams.append('data_inicio', params.dataInicio);
    if (params?.dataFim) queryParams.append('data_fim', params.dataFim);
    queryParams.append('page', params.page.toString());
    if (params?.limit) queryParams.append('limite_por_pagina', params.limit.toString());

    const endpoint = `/clientes${queryParams.toString() ? `?${queryParams}` : ''}`;
    return makeRequest(endpoint);
  }

  // Fetch all pages automatically
  let allClientes: any[] = [];
  let currentPage = 1;

  console.log('[getClientes] Fetching all pages with pagination...');

  while (true) {
    const queryParams = new URLSearchParams();
    if (params?.dataInicio) queryParams.append('data_inicio', params.dataInicio);
    if (params?.dataFim) queryParams.append('data_fim', params.dataFim);
    queryParams.append('pagina', currentPage.toString());

    const endpoint = `/clientes${queryParams.toString() ? `?${queryParams}` : ''}`;
    console.log(`[getClientes] Fetching page ${currentPage}...`);
    
    const response = await makeRequest(endpoint);
    const clientes = response.data || [];
    const meta = response.meta;
    
    console.log(`[getClientes] Page ${currentPage}: ${clientes.length} clientes`);
    console.log(`[getClientes] Meta:`, JSON.stringify(meta));
    allClientes.push(...clientes);
    
    // Check if there's a next page using the meta information
    if (!meta || !meta.proxima_pagina) {
      console.log(`[getClientes] No more pages. Total: ${allClientes.length} clientes`);
      break;
    }

    currentPage = meta.proxima_pagina;

    // Safety limit to prevent infinite loops
    if (currentPage > 50) {
      console.warn('[getClientes] Reached maximum page limit (50)');
      break;
    }
  }

  // Return in the same format as the original function
  return {
    code: 200,
    status: 'success' as const,
    message: 'Success',
    meta: [],
    data: allClientes,
  };
}

/**
 * Test API connection
 */
export async function testConnection() {
  try {
    const response = await makeRequest('/clientes');
    return {
      success: true,
      message: 'Connection successful',
      data: response,
    };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Connection failed',
      error,
    };
  }
}

// Save API credentials
export async function saveApiCredentials(accessKey: string, secretKey: string, apiUrl?: string) {
  const { setApiCredentials } = await import('./db');
  await setApiCredentials(accessKey, secretKey, apiUrl);
}
