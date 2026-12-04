import { useState } from 'react'
import { CheckCircle2, Download, ExternalLink, FileCode2, Puzzle, ShieldCheck } from 'lucide-react'
import { EXTENSION_FILES, INSTALL_STEPS } from '../lib/chromeExtension'
import { downloadBlob, zipTextFiles } from '../lib/zip'
import ImportByUrl from '../components/ImportByUrl'

/**
 * Download Extension — ships a working Manifest V3 extension built in the browser
 * and zipped on demand, so there is no binary to keep in the repository.
 */
export default function ExtensionPage({ notify, onImported }: { notify: (message: string) => void; onImported?: (productId: string) => void }) {
  const [built, setBuilt] = useState(false)

  const download = () => {
    const blob = zipTextFiles(EXTENSION_FILES)
    downloadBlob(blob, 'safedropship-chrome-extension.zip')
    setBuilt(true)
    notify('Extension downloaded — unzip it, then load it from chrome://extensions')
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Download Extension</h1>
        <p className="text-sm text-slate-400 mt-1">
          One-click “Import to SafeDropship” buttons on AliExpress, 1688, Alibaba, CJ Dropshipping and DSers product pages.
        </p>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 glass-card rounded-2xl p-5">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-xl maroon-btn flex items-center justify-center shrink-0">
              <Puzzle className="w-6 h-6 text-white" />
            </div>
            <div className="flex-1">
              <div className="font-semibold">SafeDropship Import · Chrome / Edge / Brave</div>
              <div className="text-xs text-slate-400 mt-1">
                Manifest V3 · reads only the active tab URL · no page, cookie or account data is collected.
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-glassborder bg-navy-900/50 p-3">
            <div className="text-[10px] uppercase tracking-wide text-slate-500 mb-2 flex items-center gap-1.5">
              <FileCode2 className="w-3 h-3" /> {EXTENSION_FILES.length} files inside the archive
            </div>
            <div className="flex flex-wrap gap-1.5">
              {EXTENSION_FILES.map(file => (
                <span key={file.name} className="px-2 py-1 rounded-lg border border-glassborder text-[10px] font-mono text-slate-300">{file.name}</span>
              ))}
            </div>
          </div>

          <button onClick={download} className="mt-4 w-full sm:w-auto maroon-btn text-white text-sm font-bold px-6 py-3 rounded-xl flex items-center justify-center gap-2">
            <Download className="w-4 h-4" /> Download extension (.zip)
          </button>
          {built && (
            <div className="mt-3 flex items-center gap-2 text-[11px] text-emerald-400">
              <CheckCircle2 className="w-4 h-4" /> Downloaded. Chrome will not run a .zip directly — unzip it first, then Load unpacked.
            </div>
          )}

          <div className="mt-4 grid sm:grid-cols-2 gap-2 text-[11px] text-slate-400">
            <div className="flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> No seller credentials leave your browser</div>
            <div className="flex items-center gap-1.5"><ExternalLink className="w-3.5 h-3.5 text-slateblue-400" /> Opens your own workspace URL</div>
          </div>
        </div>

        <div className="glass-card rounded-xl p-5">
          <div className="font-semibold mb-3">Install in 6 steps</div>
          <ol className="space-y-3">
            {INSTALL_STEPS.map((step, index) => (
              <li key={step.title} className="flex gap-2.5">
                <span className="w-5 h-5 shrink-0 rounded-full bg-maroon-700/30 border border-maroon-600/40 text-[10px] font-bold text-maroon-300 flex items-center justify-center">{index + 1}</span>
                <div>
                  <div className="text-xs font-semibold">{step.title}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">{step.detail}</div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <ImportByUrl notify={notify} onImported={onImported} />

      <div className="glass-card rounded-xl p-5">
        <div className="font-semibold mb-2">Prefer no extension?</div>
        <p className="text-xs text-slate-400 leading-snug">
          Paste a product link into Import by URL above — the SafeDropship server reads the title, images, price and variants from AliExpress, 1688, Alibaba, CJ Dropshipping and DSers pages and saves the product to your account. No API key needed for this path.
        </p>
      </div>
    </div>
  )
}
