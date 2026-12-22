param([switch]$TestOnly)
$ErrorActionPreference='Stop'
$manager=New-Object -ComObject WIA.DeviceManager
$device=$null
foreach($entry in $manager.DeviceInfos){
 if($entry.Type -eq 1){$device=$entry.Connect();break}
}
if(!$device){throw 'No Windows WIA scanner available.'}
$item=$device.Items.Item(1)
$picture=$item.Transfer('{B96B3CAE-0728-11D3-9D7B-0000F81EF32E}')
if(!$picture -or $picture.Width -lt 1){throw 'Scanner returned no image.'}
if($TestOnly){Write-Output ("Scanner returned {0} x {1} pixels. Format {2}" -f $picture.Width,$picture.Height,$picture.FormatID);exit 0}
$convert=New-Object -ComObject WIA.ImageProcess
$convert.Filters.Add($convert.FilterInfos.Item('Scale').FilterID)
$convert.Filters.Item(1).Properties.Item('MaximumWidth').Value=2550
$convert.Filters.Item(1).Properties.Item('MaximumHeight').Value=3500
$convert.Filters.Add($convert.FilterInfos.Item('Convert').FilterID)
$convert.Filters.Item(2).Properties.Item('FormatID').Value='{B96B3CAE-0728-11D3-9D7B-0000F81EF32E}'
$convert.Filters.Item(2).Properties.Item('Quality').Value=88
$image=$convert.Apply($picture)
$bytes=[byte[]]$image.FileData.BinaryData
[Console]::Out.Write([Convert]::ToBase64String($bytes))
