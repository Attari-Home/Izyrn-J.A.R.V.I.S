import { app, desktopCapturer, screen } from 'electron'
import { unlinkSync, writeFileSync } from 'fs'
import { join } from 'path'
import { WINRT, powershell } from './powershell'
import { hideFromCapture } from './windows'

const READ_TEXT = `${WINRT}
[void][Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
[void][Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
[void][Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
$file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($env:JARVIS_IMAGE)) ([Windows.Storage.StorageFile])
$stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
$decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
$bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
$result = Await ([Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages().RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
$stream.Dispose()
($result.Lines | ForEach-Object { $_.Text }) -join "\`n"`

/** Takes a picture of the screen the mouse is on, without JARVIS's own windows. */
export async function captureScreen(): Promise<Buffer> {
  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  const { size, scaleFactor } = display
  return hideFromCapture(async () => {
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: Math.round(size.width * scaleFactor), height: Math.round(size.height * scaleFactor) },
    })
    return (sources.find((s) => s.display_id === String(display.id)) || sources[0]).thumbnail.toPNG()
  })
}

export async function textIn(png: Buffer): Promise<string> {
  const path = join(app.getPath('temp'), `jarvis-screen-${Date.now()}.png`)
  writeFileSync(path, png)
  try {
    return await powershell(READ_TEXT, { JARVIS_IMAGE: path })
  } finally {
    unlinkSync(path)
  }
}

export async function readScreen() {
  const text = await textIn(await captureScreen())
  return text ? { text_on_screen: text.slice(0, 1800) } : { error: 'There is no readable text on the screen' }
}
