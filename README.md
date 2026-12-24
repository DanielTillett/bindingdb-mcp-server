# BindingDB MCP server

The `bindingdb_data` tool uses [BindingDB REST](https://www.bindingdb.org/rwd/bind/BindingDBRESTfulAPI.jsp). The target methods `get_ligands_by_target` and `get_ki_by_target` require `uniprot_id`. The former defaults to IC50. The server forwards the affinity cutoff in nM and preserves reported qualifiers. An empty list cannot distinguish an unknown accession from a target without data.

`search_by_smiles` accepts a similarity percentage and reports whether the returned list was truncated. Name, monomer and target detail lookups from the previous server are omitted because they lacked documented endpoints. An empty HTTP 200 body is retried once. Persistent empty bodies and malformed data are errors.

## Local checks

Use Node.js 26 or later. Run `npm ci` and `npm test` to compile and test over MCP stdio using offline fixtures. Run `npm start` to start the built server.
