#!/usr/bin/env node
/**
 * BindingDB MCP Server
 * Single-tool server providing access to BindingDB binding affinity data
 * for drug-target interactions, compound search, and target information.
 */
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema, } from '@modelcontextprotocol/sdk/types.js';
import axios from 'axios';
// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function txt(data) {
    return {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
    };
}
function err(msg) {
    return {
        content: [{ type: 'text', text: JSON.stringify({ error: msg }) }],
        isError: true,
    };
}
// ---------------------------------------------------------------------------
// API client
// ---------------------------------------------------------------------------
const BASE_URL = 'https://www.bindingdb.org/axis2/services/BDBService';
const api = axios.create({
    baseURL: BASE_URL,
    timeout: 30000,
    headers: {
        Accept: 'application/json',
        'User-Agent': 'BindingDB-MCP-Server/1.0.0',
    },
});
// ---------------------------------------------------------------------------
// Method handlers
// ---------------------------------------------------------------------------
async function getLigandsByTarget(args) {
    const uniprotId = args.uniprot_id;
    if (!uniprotId)
        return err('uniprot_id is required');
    const affinityType = args.affinity_type || 'IC50';
    const affinityCutoff = args.affinity_cutoff || 10000;
    const res = await api.get('/getLigandsByUniprotID', {
        params: {
            uniprot_id: uniprotId,
            affinity_type: affinityType,
            affinity_cutoff: affinityCutoff,
            response: 'json',
        },
    });
    return txt(res.data);
}
async function searchByName(args) {
    const compoundName = args.compound_name;
    if (!compoundName)
        return err('compound_name is required');
    const limit = args.limit || 50;
    const res = await api.get('/getAffinitiesByCompoundName', {
        params: {
            compound_name: compoundName,
            response: 'json',
            max_results: limit,
        },
    });
    return txt(res.data);
}
async function searchBySmiles(args) {
    const smiles = args.smiles;
    if (!smiles)
        return err('smiles is required');
    const similarity = args.similarity || 90;
    const limit = args.limit || 50;
    const res = await api.get('/getAffinitiesByBEI', {
        params: {
            SMILES: smiles,
            similarity,
            response: 'json',
            max_results: limit,
        },
    });
    return txt(res.data);
}
async function getTargetInfo(args) {
    const uniprotId = args.uniprot_id;
    if (!uniprotId)
        return err('uniprot_id is required');
    const res = await api.get('/getTargetByUniprotID', {
        params: {
            uniprot_id: uniprotId,
            response: 'json',
        },
    });
    return txt(res.data);
}
async function getLigandInfo(args) {
    const monomerId = args.monomerid;
    if (!monomerId)
        return err('monomerid is required');
    const res = await api.get('/getLigandByMONOMERID', {
        params: {
            monomerid: monomerId,
            response: 'json',
        },
    });
    return txt(res.data);
}
async function searchByTargetName(args) {
    const targetName = args.target_name;
    if (!targetName)
        return err('target_name is required');
    const affinityType = args.affinity_type || 'IC50';
    const affinityCutoff = args.affinity_cutoff || 10000;
    const res = await api.get('/getLigandsByTargetName', {
        params: {
            target_name: targetName,
            affinity_type: affinityType,
            affinity_cutoff: affinityCutoff,
            response: 'json',
        },
    });
    return txt(res.data);
}
async function getKiByTarget(args) {
    const uniprotId = args.uniprot_id;
    if (!uniprotId)
        return err('uniprot_id is required');
    const cutoff = args.affinity_cutoff || 10000;
    const res = await api.get('/getKiByUniprotID', {
        params: {
            uniprot_id: uniprotId,
            cutoff,
            response: 'json',
        },
    });
    return txt(res.data);
}
// ---------------------------------------------------------------------------
// Server setup
// ---------------------------------------------------------------------------
const METHODS = [
    'get_ligands_by_target',
    'search_by_name',
    'search_by_smiles',
    'get_target_info',
    'get_ligand_info',
    'search_by_target_name',
    'get_ki_by_target',
];
const server = new Server({ name: 'bindingdb-server', version: '1.0.0' }, { capabilities: { tools: {} } });
server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
        {
            name: 'bindingdb_data',
            description: 'Query BindingDB for binding affinity data including drug-target interactions, compound search by name or structure, target protein information, and Ki/IC50/Kd/EC50 measurements. Choose a method and supply its parameters. Note: The BindingDB API may be intermittently unavailable.',
            inputSchema: {
                type: 'object',
                properties: {
                    method: {
                        type: 'string',
                        enum: METHODS,
                        description: [
                            'get_ligands_by_target - Get compounds binding a target protein by UniProt ID',
                            'search_by_name - Search compounds by name (e.g., "imatinib")',
                            'search_by_smiles - Search by SMILES structure with Tanimoto similarity',
                            'get_target_info - Get target protein info by UniProt ID',
                            'get_ligand_info - Get ligand details by BindingDB monomer ID',
                            'search_by_target_name - Search by target name instead of UniProt ID',
                            'get_ki_by_target - Get Ki values specifically for a target',
                        ].join('\n'),
                    },
                    uniprot_id: {
                        type: 'string',
                        description: 'UniProt accession (e.g., "P00519"). For get_ligands_by_target, get_target_info, get_ki_by_target.',
                    },
                    compound_name: {
                        type: 'string',
                        description: 'Compound/drug name (e.g., "imatinib"). For search_by_name.',
                    },
                    smiles: {
                        type: 'string',
                        description: 'SMILES string for structure search. For search_by_smiles.',
                    },
                    target_name: {
                        type: 'string',
                        description: 'Target protein name (e.g., "ABL1"). For search_by_target_name.',
                    },
                    monomerid: {
                        type: 'string',
                        description: 'BindingDB monomer ID. For get_ligand_info.',
                    },
                    affinity_type: {
                        type: 'string',
                        enum: ['Ki', 'Kd', 'IC50', 'EC50'],
                        description: 'Type of affinity measurement (default: IC50). For get_ligands_by_target, search_by_target_name.',
                    },
                    affinity_cutoff: {
                        type: 'number',
                        description: 'Max affinity value in nM (default: 10000). For get_ligands_by_target, search_by_target_name, get_ki_by_target.',
                    },
                    similarity: {
                        type: 'number',
                        description: 'Tanimoto similarity threshold 1-100 (default: 90). For search_by_smiles.',
                    },
                    limit: {
                        type: 'number',
                        description: 'Max results (default: 50). For search_by_name, search_by_smiles.',
                    },
                },
                required: ['method'],
            },
        },
    ],
}));
server.setRequestHandler(CallToolRequestSchema, async (request) => {
    if (request.params.name !== 'bindingdb_data') {
        return err(`Unknown tool: ${request.params.name}`);
    }
    const args = (request.params.arguments ?? {});
    const method = args.method;
    try {
        switch (method) {
            case 'get_ligands_by_target':
                return await getLigandsByTarget(args);
            case 'search_by_name':
                return await searchByName(args);
            case 'search_by_smiles':
                return await searchBySmiles(args);
            case 'get_target_info':
                return await getTargetInfo(args);
            case 'get_ligand_info':
                return await getLigandInfo(args);
            case 'search_by_target_name':
                return await searchByTargetName(args);
            case 'get_ki_by_target':
                return await getKiByTarget(args);
            default:
                return err(`Unknown method: ${method}. Valid: ${METHODS.join(', ')}`);
        }
    }
    catch (e) {
        const axErr = e;
        if (axErr.response) {
            return err(`BindingDB API ${axErr.response.status}: ${axErr.response.statusText}. Note: The BindingDB REST API at bindingdb.org is intermittently available and may be temporarily down.`);
        }
        if (axErr.code === 'ECONNREFUSED' || axErr.code === 'ENOTFOUND' || axErr.code === 'ETIMEDOUT') {
            return err(`BindingDB API is unreachable (${axErr.code}). The BindingDB REST API at bindingdb.org is intermittently available and may be temporarily down. Please try again later.`);
        }
        return err(e instanceof Error ? e.message : String(e));
    }
});
async function main() {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error('BindingDB MCP Server running on stdio');
}
main().catch((e) => {
    console.error('Server error:', e);
    process.exit(1);
});
