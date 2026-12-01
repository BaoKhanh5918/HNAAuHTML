# Employee API

The API reads `../data.csv` the first time it starts, then keeps employee data in
`api/data/employees.json`. Add, edit, and delete requests update that JSON file,
so changes survive page reloads and API restarts without browser storage.

Run the backend from this directory:

```powershell
dotnet run
```

Keep it running, then open the frontend with VS Code Live Server on port 5500.
The API listens at `http://localhost:5101`; its OpenAPI document is available at
`http://localhost:5101/openapi/v1.json` in Development.
