const { app, BrowserWindow, ipcMain, protocol, screen, session } = require('electron/main')
const fs = require('node:fs/promises')
const path = require('node:path')

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true }
  }
])

const getPetBounds = () => {
  const workArea = screen.getPrimaryDisplay().workArea
  return {
    x: Math.max(workArea.x + 8, workArea.x + workArea.width - 216),
    y: Math.max(workArea.y + 8, workArea.y + workArea.height - 216),
    width: 200,
    height: 200
  }
}

const createWindow = () => {
  const win = new BrowserWindow({
    ...getPetBounds(),
    minWidth: 200,
    minHeight: 200,
    maxWidth: 200,
    maxHeight: 200,
    resizable: false,
    fullscreenable: false,
    frame: false,
    alwaysOnTop: true,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  win.loadURL('app://posture-pal/index.html')
}

ipcMain.handle('posture-pal:set-view', (event, view) => {
  const win = BrowserWindow.fromWebContents(event.sender)
  if (!win || !['pet', 'dashboard'].includes(view)) return

  if (view === 'dashboard') {
    win.setAlwaysOnTop(false)
    win.setResizable(true)
    win.setMaximumSize(0, 0)
    win.setMinimumSize(760, 640)
    win.setSize(1100, 780)
    win.center()
  } else {
    win.setAlwaysOnTop(true)
    win.setResizable(false)
    win.setMinimumSize(200, 200)
    win.setMaximumSize(200, 200)
    win.setBounds(getPetBounds())
  }

  win.webContents.send('posture-pal:view-changed', view)
})

app.whenReady().then(() => {
  protocol.handle('app', async (request) => {
    const url = new URL(request.url)
    if (url.hostname !== 'posture-pal') {
      return new Response('Not found', { status: 404 })
    }

    const requestedPath = decodeURIComponent(url.pathname)
    const filePath = path.resolve(__dirname, `.${requestedPath}`)
    const relativePath = path.relative(__dirname, filePath)
    if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
      return new Response('Not found', { status: 404 })
    }

    try {
      const contents = await fs.readFile(filePath)
      const contentTypes = {
        '.css': 'text/css; charset=utf-8',
        '.html': 'text/html; charset=utf-8',
        '.js': 'text/javascript; charset=utf-8',
        '.mjs': 'text/javascript; charset=utf-8',
        '.svg': 'image/svg+xml',
        '.wasm': 'application/wasm'
      }
      const contentType = contentTypes[path.extname(filePath)] || 'application/octet-stream'
      return new Response(contents, { headers: { 'Content-Type': contentType } })
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'EISDIR') {
        return new Response('Not found', { status: 404 })
      }
      console.error(`Could not load app resource: ${filePath}`, error)
      return new Response('Unable to load app resource', { status: 500 })
    }
  })

  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const isLocalApp = webContents.getURL().startsWith('app://posture-pal/')
    callback(permission === 'media' && isLocalApp)
  })

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})