// Unicode GUI launcher for the extracted x64 package.
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <winternl.h>

#define CAP 32768
static WCHAR folder[CAP], editor[CAP], runtime[CAP], data[CAP], path[CAP], command[CAP];
static STARTUPINFOW startup;
static PROCESS_INFORMATION child;

static void fail(const WCHAR *message) {
    MessageBoxW(NULL, message, L"Landing Builder", MB_OK | MB_ICONERROR);
    ExitProcess(1);
}

static void join(WCHAR *result, const WCHAR *parent, const WCHAR *suffix) {
    if (lstrlenW(parent) + lstrlenW(suffix) >= CAP)
        fail(L"La ruta es demasiado larga. Extrae el ZIP en una carpeta más corta.");
    lstrcpyW(result, parent);
    lstrcatW(result, suffix);
}

static void allow_renderer(void) {
    RTL_OSVERSIONINFOEXW version = {sizeof(version)};
    if (RtlGetVersion((void *)&version) != 0)
        fail(L"No se pudo identificar la versión de Windows.");
    if (version.dwBuildNumber >= 22000) return;
    // Windows 10 requires read/execute access for the renderer's AppContainer.
    WCHAR system_dir[MAX_PATH];
    UINT length = GetSystemDirectoryW(system_dir, MAX_PATH);
    if (!length || length >= MAX_PATH) fail(L"No se encontró el directorio de Windows.");
    join(path, system_dir, L"\\icacls.exe");
    lstrcpyW(command, L"icacls.exe \"WebView2\" /grant:r *S-1-15-2-1:(OI)(CI)(RX) *S-1-15-2-2:(OI)(CI)(RX)");
    if (!CreateProcessW(path, command, NULL, NULL, FALSE, CREATE_NO_WINDOW, NULL, folder, &startup, &child))
        fail(L"No se pudieron preparar los permisos de WebView2.");
    WaitForSingleObject(child.hProcess, INFINITE);
    DWORD status = 1;
    GetExitCodeProcess(child.hProcess, &status);
    CloseHandle(child.hThread);
    CloseHandle(child.hProcess);
    if (status) fail(L"Extrae la carpeta completa en una unidad NTFS local donde puedas escribir.");
}

void launch(void) {
    DWORD length = GetModuleFileNameW(NULL, folder, CAP);
    if (!length || length >= CAP) fail(L"No se pudo localizar el editor.");
    while (length && folder[length - 1] != L'\\') length--;
    if (!length) fail(L"No se pudo localizar la carpeta.");
    folder[length] = 0;
    join(runtime, folder, L"WebView2");
    join(editor, folder, L"App\\Editor.exe");
    join(data, folder, L"Datos");
    join(path, runtime, L"\\msedgewebview2.exe");
    if (GetFileAttributesW(path) == INVALID_FILE_ATTRIBUTES || GetFileAttributesW(editor) == INVALID_FILE_ATTRIBUTES)
        fail(L"Extrae el ZIP completo antes de abrir el editor.");
    if (!CreateDirectoryW(data, NULL) && GetLastError() != ERROR_ALREADY_EXISTS)
        fail(L"El editor necesita escribir en la carpeta Datos. Elige una carpeta con permiso de escritura.");
    if (!SetEnvironmentVariableW(L"WEBVIEW2_BROWSER_EXECUTABLE_FOLDER", runtime) ||
        !SetEnvironmentVariableW(L"WEBVIEW2_USER_DATA_FOLDER", data))
        fail(L"No se pudo preparar WebView2.");
    startup.cb = sizeof(startup);
    allow_renderer();
    if (!CreateProcessW(editor, NULL, NULL, NULL, FALSE, 0, NULL, folder, &startup, &child))
        fail(L"No se pudo abrir el editor. Comprueba que se extrajo el ZIP completo.");
    CloseHandle(child.hThread);
    CloseHandle(child.hProcess);
    ExitProcess(0);
}
