using System;
using System.IO;
using System.Diagnostics;
using System.Windows.Forms;
using System.Drawing;
using System.Net;
using System.Threading;
class Desk : ApplicationContext {
 const string url="http://127.0.0.1:43128/";
 NotifyIcon tray;
 Process server;
 string welcome="Use your saved password.";
 bool stopping;
 public Desk(bool silent) {
  string home=AppDomain.CurrentDomain.BaseDirectory;
  string app=Path.Combine(home,"versions",File.ReadAllText(Path.Combine(home,"lab-current.txt")).Trim());
  var start=new ProcessStartInfo(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"nodejs","node.exe"),"server/index.js");
  start.WorkingDirectory=app;start.UseShellExecute=false;start.CreateNoWindow=true;
  start.RedirectStandardOutput=true;
  var env=start.EnvironmentVariables;
  env["LIMS_LOCAL_LAB"]="1";env["LIMS_PRACTICE"]="0";
  env["LIMS_MASTER_SOURCE"]=Path.Combine(home,"server","practice.sqlite");
  Directory.CreateDirectory(Path.Combine(home,"lab-data"));env["LIMS_SMOKE"]="0";env["LIMS_OPEN"]="0";env["PORT"]="43128";
  env["LIMS_DATA_DIR"]=Path.Combine(home,"lab-data");env["LIMS_BACKUP_DIR"]=Path.Combine(home,"lab-backups");
  server=Process.Start(start);
  string line;
  while((line=server.StandardOutput.ReadLine())!=null){
   if(line.StartsWith("Local lab. Login:"))welcome=line;
   if(line.StartsWith("Local lab workspace:"))break;
  }
  if(line==null)throw new Exception("Server launch failed. Check port 43128 and Node.js 24.13 or newer.");
  server.BeginOutputReadLine();
  var menu=new ContextMenuStrip();
  menu.Items.Add("Open Lifelong LIMS",null,(s,e)=>Process.Start(url));
  menu.Items.Add("Local lab login",null,(s,e)=>ShowLogin());
  menu.Items.Add("Exit and stop server",null,(s,e)=>Stop());
  tray=new NotifyIcon{Text="Lifelong LIMS · Local lab",Icon=SystemIcons.Application,ContextMenuStrip=menu,Visible=true};
  tray.DoubleClick+=(s,e)=>Process.Start(url);
  var timer=new System.Windows.Forms.Timer{Interval=2500};
  timer.Tick+=(s,e)=>{if(server.HasExited&&!stopping){timer.Stop();Stop();}};
  timer.Start();
  Application.ApplicationExit+=(s,e)=>Stop();
  if(!silent){Process.Start(url);if(welcome.StartsWith("Local lab"))ShowLogin();}
  else tray.ShowBalloonTip(7000,"Lifelong LIMS","Ready. Right-click this icon for your local lab login.",ToolTipIcon.Info);
 }
 void ShowLogin(){MessageBox.Show(welcome,"Lifelong LIMS | Local lab");}
 void Stop(){if(stopping)return;stopping=true;tray.Visible=false;tray.Dispose();if(!server.HasExited)server.Kill();ExitThread();}
 [STAThread] static void Main(string[] args){
  try{
   Application.EnableVisualStyles();
   using(var client=new WebClient()){
    client.Proxy=null;
    try{if(client.DownloadString(url+"api/practice").Contains("\"local\":true")){if(args.Length==0)Process.Start(url);return;}}catch(WebException){}
   }
   Application.Run(new Desk(args.Length>0));
  }catch(Exception ex){MessageBox.Show(ex.Message,"Lifelong LIMS");}
 }
}