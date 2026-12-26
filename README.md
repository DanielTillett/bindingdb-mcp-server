# BindingDB MCP server

Find reported binding measurements by target or search by structure.

Target queries require a UniProt accession. Keep the reported qualifier, measurement type and units with each value.

## Connect a client

Use Node.js 26 or later. Run these commands in the repository directory.

```sh
npm ci
npm test
```

Replace `/absolute/path/to` with the directory that contains your checkout. Add this entry to your client’s Model Context Protocol (MCP) configuration. The client starts the server over standard input and output.

```json
{
  "mcpServers": {
    "bindingdb": {
      "command": "node",
      "args": [
        "/absolute/path/to/bindingdb-mcp-server/build/index.js"
      ]
    }
  }
}
```

## Try a request

Select `bindingdb_data` in your MCP client. Pass this JSON as the tool arguments.

```json
{
  "method": "get_ligands_by_target",
  "uniprot_id": "P00176"
}
```

## Use with BioClaw

Set `BINDINGDB_MCP_SERVER_PATH` in BioClaw’s `.env` to the absolute path of this checkout. Run `npm run test:proteins` from BioClaw to check the [whole suite](https://github.com/DanielTillett/bioclaw/blob/main/docs/servers.md). Prepare the other servers in the suite first.

## Operation reference

The server exposes 1 tool and 3 operations.

### `bindingdb_data`

Pass one of these values in `method`. Use `tools/list` to check the input schema. Each row shows the other fields in one example request. A dash means the example used only `method`.

| Method | Example fields |
| --- | --- |
| `get_ligands_by_target` | `uniprot_id` |
| `get_ki_by_target` | `uniprot_id` |
| `search_by_smiles` | `smiles`, `limit` |

## Reading the results

The `bindingdb_data` tool uses [BindingDB REST](https://www.bindingdb.org/rwd/bind/BindingDBRESTfulAPI.jsp). The target methods `get_ligands_by_target` and `get_ki_by_target` require `uniprot_id`. The former defaults to IC50. The server forwards the affinity cutoff in nM and preserves reported qualifiers. An empty list cannot distinguish an unknown accession from a target without data.

`search_by_smiles` accepts a similarity percentage and reports whether the returned list was truncated. Name, monomer and target detail lookups from the previous server are omitted because they lacked documented endpoints.

If an HTTP 200 response has an empty body, incomplete JSON, a missing measurements array or a malformed row, the server retries up to twice. It waits 0.5 seconds before the first retry and 1 second before the second. All attempts share a 40-second deadline. Persistent failures return an error. A valid empty array returns zero results immediately. Explicit provider errors and retry instructions stop the lookup.
