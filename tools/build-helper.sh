cd "$(dirname "$0")/.." && dotnet build helper/helper.csproj -c Release -o helper/out -nologo -v q 2>&1 | grep -E "error|Warn|Error" | sort -u | head; ls -la helper/out
