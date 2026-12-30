import { execFile } from 'child_process'

// Values are passed as environment variables so they can never be parsed as PowerShell code
export function powershell(script: string, values: Record<string, string> = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      timeout: 60000,
      windowsHide: true,
      env: { ...process.env, ...values },
    }, (err, stdout, stderr) => {
      if (err) reject(new Error((stderr || err.message).trim().slice(0, 600)))
      else resolve(stdout.trim().slice(0, 2000))
    })
  })
}

/** Lets a script use modern Windows features: Await (an operation) (its result type) */
export const WINRT = `
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
function Await($operation, $type) { $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation)); [void]$task.Wait(10000); $task.Result }
`
