$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -ReferencedAssemblies System.Windows.Forms @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;

public static class PoeCopy {
    private const int PointerTolerancePixels = 4;
    [StructLayout(LayoutKind.Sequential)]
    private struct Point { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)]
    private struct Keyboard { public ushort key, scan; public uint flags, time; public UIntPtr extra; }
    [StructLayout(LayoutKind.Sequential)]
    private struct Mouse { public int x, y; public uint data, flags, time; public UIntPtr extra; }
    [StructLayout(LayoutKind.Explicit)]
    private struct InputValue {
        [FieldOffset(0)] public Keyboard keyboard;
        [FieldOffset(0)] public Mouse mouse;
    }
    [StructLayout(LayoutKind.Sequential)]
    private struct Input { public uint type; public InputValue value; }

    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetWindowText(IntPtr window, StringBuilder text, int capacity);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);
    [DllImport("user32.dll")] private static extern bool GetPhysicalCursorPos(out Point point);
    [DllImport("user32.dll")] private static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll")] private static extern uint GetClipboardSequenceNumber();
    [DllImport("user32.dll")] private static extern IntPtr GetClipboardOwner();
    [DllImport("user32.dll")] private static extern uint SendInput(uint count, Input[] inputs, int size);

    private static uint Owner(IntPtr window) {
        uint pid;
        return GetWindowThreadProcessId(window, out pid) == 0 ? 0 : pid;
    }
    private static bool IsGame(IntPtr window) {
        uint pid = Owner(window);
        if (pid == 0) return false;
        try {
            using (Process game = Process.GetProcessById((int)pid)) {
                if (!Regex.IsMatch(game.ProcessName, @"^PathOfExile(?:2)?(?:Steam|EGS|Epic|Kakao|_x64)*$", RegexOptions.IgnoreCase)) return false;
            }
            var title = new StringBuilder(256);
            GetWindowText(window, title, title.Capacity);
            return Regex.IsMatch(title.ToString(), @"Path of Exile\s*2", RegexOptions.IgnoreCase);
        } catch (ArgumentException) { return false; }
        catch (InvalidOperationException) { return false; }
    }
    private static string CheckTarget(IntPtr window, int x, int y) {
        Point cursor;
        if (GetForegroundWindow() != window) return "outside";
        if (!GetPhysicalCursorPos(out cursor) ||
            Math.Abs(cursor.X - x) > PointerTolerancePixels || Math.Abs(cursor.Y - y) > PointerTolerancePixels) return "moved";
        return null;
    }
    private static bool OtherKeyHeld() {
        return GetAsyncKeyState(0x10) < 0 || GetAsyncKeyState(0x12) < 0;
    }
    private static bool MouseHeld() {
        return GetAsyncKeyState(0x01) < 0 || GetAsyncKeyState(0x02) < 0;
    }
    private static Input Key(ushort vk, bool release) {
        return new Input { type = 1, value = new InputValue { keyboard = new Keyboard { key = vk, flags = release ? 2u : 0u } } };
    }
    private static bool Copy() {
        bool controlHeld = GetAsyncKeyState(0x11) < 0;
        var keys = new List<Input>(4);
        if (!controlHeld) keys.Add(Key(0x11, false));
        keys.Add(Key(0x43, false));
        keys.Add(Key(0x43, true));
        if (!controlHeld) keys.Add(Key(0x11, true));
        return SendInput((uint)keys.Count, keys.ToArray(), Marshal.SizeOf(typeof(Input))) == keys.Count;
    }
    public static string Capture(int x, int y) {
        IntPtr window = GetForegroundWindow();
        if (!IsGame(window)) return "outside";
        string problem = CheckTarget(window, x, y);
        if (problem != null) return problem;
        var timer = Stopwatch.StartNew();
        bool mouseWasHeld = MouseHeld();
        while ((OtherKeyHeld() || MouseHeld()) && timer.ElapsedMilliseconds < 650) {
            mouseWasHeld |= MouseHeld();
            problem = CheckTarget(window, x, y);
            if (problem != null) return problem;
            Thread.Sleep(5);
        }
        if (OtherKeyHeld() || MouseHeld()) return "held";
        if (mouseWasHeld) Thread.Sleep(25);
        uint gameId = Owner(window);
        uint sequence = GetClipboardSequenceNumber();
        problem = CheckTarget(window, x, y);
        if (problem != null) return problem;
        if (MouseHeld()) return "held";
        if (!Copy()) return "input-failed";

        timer.Restart();
        bool retried = false;
        while (timer.ElapsedMilliseconds < 1000) {
            problem = CheckTarget(window, x, y);
            if (problem != null) return problem;
            if (GetClipboardSequenceNumber() != sequence) {
                uint clipboardId = Owner(GetClipboardOwner());
                try {
                    if (clipboardId != 0 && clipboardId != gameId) {
                        Thread.Sleep(8);
                        continue;
                    }
                    uint reading = GetClipboardSequenceNumber();
                    string text = Clipboard.GetText();
                    if (reading == GetClipboardSequenceNumber() && text.Length <= 32000 &&
                        Regex.IsMatch(text, @"(?m)^Item Class:") && Regex.IsMatch(text, @"(?m)^Rarity:")) {
                        problem = CheckTarget(window, x, y);
                        if (problem != null) return problem;
                        Console.WriteLine("aiming");
                        return "item " + Convert.ToBase64String(Encoding.UTF8.GetBytes(text));
                    }
                } catch (ExternalException) {}
            }
            if (!retried && timer.ElapsedMilliseconds >= 200 && !OtherKeyHeld() && !MouseHeld()) {
                retried = true;
                problem = CheckTarget(window, x, y);
                if (problem != null) return problem;
                Copy();
            }
            Thread.Sleep(2);
        }
        return "empty";
    }
}
'@
[Console]::WriteLine('ready')
while ($null -ne ($line = [Console]::ReadLine())) {
    if ($line -notmatch '^(-?\d+) (-?\d+)$') { [Console]::WriteLine('input-failed'); continue }
    try { [Console]::WriteLine([PoeCopy]::Capture([int]$Matches[1], [int]$Matches[2])) }
    catch { [Console]::WriteLine('input-failed') }
}
