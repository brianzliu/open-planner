type DesktopCommand =
  | { command: 'saveFile'; name: string; contents: string }
  | { command: 'notificationPermission' | 'requestNotifications' }
  | { command: 'notify'; title: string; body: string; tag?: string }
  | { command: 'connectGoogle'; clientId: string; clientSecret?: string }
  | { command: 'cancelGoogle' }
  | { command: 'disconnectGoogle'; token: string }

const desktop = (globalThis as typeof globalThis & {
  webkit?: { messageHandlers?: { openPlanner?: { postMessage(message: DesktopCommand): Promise<unknown> } } }
}).webkit?.messageHandlers?.openPlanner

export const isDesktop = Boolean(desktop)
export const desktopRequest = <T>(message: DesktopCommand) => desktop!.postMessage(message) as Promise<T>

export async function notificationPermission(): Promise<NotificationPermission> {
  if (isDesktop) return desktopRequest<NotificationPermission>({ command: 'notificationPermission' }).catch(() => 'denied')
  return 'Notification' in window ? Notification.permission : 'denied'
}

export function requestNotifications() {
  if (isDesktop) void desktopRequest({ command: 'requestNotifications' }).catch(() => {})
  else if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission()
}

export function showNotification(title: string, body: string, tag?: string) {
  if (isDesktop) void desktopRequest({ command: 'notify', title, body, ...(tag ? { tag } : {}) }).catch(() => {})
  else new Notification(title, { body, tag })
}
