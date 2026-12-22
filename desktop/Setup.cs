using System;
using System.IO;
using System.IO.Compression;
using System.Diagnostics;
using System.Reflection;
using System.Windows.Forms;
using System.Net.Sockets;
class Setup{
 static void Shortcut(string dir,string path,string args){
  dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
  dynamic item=shell.CreateShortcut(Path.Combine(dir,"Lifelong LIMS.lnk"));
  item.TargetPath=path;item.Arguments=args;item.WorkingDirectory=Path.GetDirectoryName(path);item.Save();
 }
 [STAThread] static int Main(string[] args){
  string here=AppDomain.CurrentDomain.BaseDirectory;
  bool local=args.Length>0&&args[0]=="--local";
  string home=local||File.Exists(Path.Combine(here,"server","practice.sqlite"))?here:Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Lifelong LIMS");
  try{
   using(var client=new TcpClient()){
    try{client.Connect("127.0.0.1",43127);throw new Exception("Exit Lifelong LIMS from the system tray before installing.");}catch(SocketException){}
   }
   string node=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"nodejs","node.exe");
   if(!File.Exists(node)||FileVersionInfo.GetVersionInfo(node).FileMajorPart<24)throw new Exception("Install Node.js 24.13+ (64-bit) first.");
   bool previous=Array.IndexOf(args,"--rollback")>=0;
   string id=previous?File.ReadAllText(Path.Combine(home,"previous.txt")).Trim():DateTime.UtcNow.ToString("yyyyMMddHHmmssfff");
   if(!System.Text.RegularExpressions.Regex.IsMatch(id,"^[0-9]{17}$"))throw new Exception("Invalid version.");
   string version=Path.Combine(home,"versions",id);
   Directory.CreateDirectory(version);Directory.CreateDirectory(Path.Combine(home,"server"));Directory.CreateDirectory(Path.Combine(home,"local-backups"));
   if(!previous)using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("payload"))
   using(var archive=new ZipArchive(stream,ZipArchiveMode.Read)){archive.ExtractToDirectory(version);}
   var start=new ProcessStartInfo(node,"snapshot.mjs"){WorkingDirectory=version,UseShellExecute=false,CreateNoWindow=true};
   using(var p=Process.Start(start)){p.WaitForExit();if(p.ExitCode!=0)throw new Exception("Database snapshot failed. Upgrade stopped.");}
   string exe=Path.Combine(home,"Lifelong LIMS.exe");
   File.Copy(Path.Combine(version,"Lifelong LIMS.exe"),exe,true);
   string marker=Path.Combine(home,"current.txt");
   File.WriteAllText(marker+".new",id);
   if(File.Exists(marker))File.Replace(marker+".new",marker,Path.Combine(home,"previous.txt"));else File.Move(marker+".new",marker);
   if(!local){
    try{Shortcut(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),exe,"");
     Shortcut(Environment.GetFolderPath(Environment.SpecialFolder.Startup),exe,"--silent");}
    catch(Exception e){MessageBox.Show("Installed. Shortcut error "+e.Message);}
    Process.Start(exe);
   }
   return 0;
  }catch(Exception ex){if(!local)MessageBox.Show(ex.Message,"Lifelong LIMS Setup");return 1;}
 }
}