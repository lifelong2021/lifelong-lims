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
  if(File.Exists(Path.Combine(home,"lab-pending.json"))){
   var update=new ProcessStartInfo(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"nodejs","node.exe"),@"desktop\activate.mjs"){UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=home};
   using(var child=Process.Start(update)){child.WaitForExit();if(child.ExitCode!=0)MessageBox.Show("Update failed. Keeping the current release.","Lifelong Local Lab");}
  }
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
  signal=new EventWaitHandle(false,EventResetMode.AutoReset,"Local\\LifelongLabLogin43128");
  var timer=new System.Windows.Forms.Timer{Interval=400};
  timer.Tick+=(s,e)=>{if(signal.WaitOne(0))ShowLogin();if(server.HasExited&&!stopping){timer.Stop();Stop();}};
  timer.Start();
  Application.ApplicationExit+=(s,e)=>Stop();
  if(!silent){Process.Start(url);if(welcome.StartsWith("Local lab"))ShowLogin();}
  else tray.ShowBalloonTip(7000,"Lifelong LIMS","Ready. Right-click this icon for your local lab login.",ToolTipIcon.Info);
 }
 EventWaitHandle signal;
 Form login;
 void ShowLogin(){
  if(login==null||login.IsDisposed){
   login=new Form{Text="Lifelong LIMS Login",ShowInTaskbar=true,StartPosition=FormStartPosition.CenterScreen,ClientSize=new Size(455,205),BackColor=Color.White,Font=new Font("Segoe UI",10),MaximizeBox=false,FormBorderStyle=FormBorderStyle.FixedSingle};
   bool temp=welcome.StartsWith("Local lab");
   var title=new Label{Text="Local Lab    /    ANKIT",Left=22,Top=18,Width=410,Height=36,Font=new Font("Segoe UI",15,FontStyle.Bold),ForeColor=Color.FromArgb(12,51,75)};
   var label=new Label{Text=temp?"Temporary password for login and Control Centre":"Use your saved administrator password.",Left=24,Top=61,Width=410};
   var field=new TextBox{Left=24,Top=90,Width=270,ReadOnly=true,Font=new Font("Consolas",14),UseSystemPasswordChar=true,Text=temp?welcome.Substring(welcome.LastIndexOf(' ')+1):"",Visible=temp};
   var show=new Button{Left=302,Top=89,Width=126,Height=33,Text="Show password",Visible=temp};
   show.Click+=(s,e)=>{field.UseSystemPasswordChar=!field.UseSystemPasswordChar;show.Text=field.UseSystemPasswordChar?"Show password":"Hide password";field.Focus();field.SelectAll();};
   var open=new Button{Text="Open Local Lab",Left=24,Top=143,Width=176,Height=40,BackColor=Color.Teal,ForeColor=Color.White,FlatStyle=FlatStyle.Flat};
   open.Click+=(s,e)=>Process.Start(url);
   login.Deactivate+=(s,e)=>{field.UseSystemPasswordChar=true;show.Text="Show password";};
   login.Controls.AddRange(new Control[]{title,label,field,show,open});
  }
  login.Show();login.WindowState=FormWindowState.Normal;login.TopMost=true;login.Activate();login.BringToFront();login.TopMost=false;
 }
 void Stop(){if(stopping)return;stopping=true;tray.Visible=false;tray.Dispose();if(!server.HasExited)server.Kill();ExitThread();}
 [STAThread] static void Main(string[] args){
  try{
   Application.EnableVisualStyles();
   using(var client=new WebClient()){
    client.Proxy=null;
    try{if(client.DownloadString(url+"api/practice").Contains("\"local\":true")){if(args.Length==0){EventWaitHandle existing;if(EventWaitHandle.TryOpenExisting("Local\\LifelongLabLogin43128",out existing)){existing.Set();existing.Dispose();}else Process.Start(url);}return;}}catch(WebException){}
   }
   Application.Run(new Desk(args.Length>0));
  }catch(Exception ex){MessageBox.Show(ex.Message,"Lifelong LIMS");}
 }
}