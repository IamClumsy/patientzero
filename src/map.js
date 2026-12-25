// The company network: 4 zones of 10 machines. Machine number = zone * 10 + index.
export const W = 1920, H = 1080;
export const ZONES = [{name: 'OFFICE', color: '#ff3355'}, {name: 'CLOUD', color: '#00eaff'}, {name: 'FACTORY', color: '#39ff4a'}, {name: 'DATA CENTER', color: '#5b8bff'}];
// attack k lives in zone k and shares its color. Purple, orange, yellow and pink are kept for the players' robots.
export const ATTACKS = [
  {name: 'Ransomware', color: '#ff3355', shape: 'square'}, {name: 'Credential thief', color: '#00eaff', shape: 'triangle'},
  {name: 'Worm', color: '#39ff4a', shape: 'circle'}, {name: 'Backdoor', color: '#5b8bff', shape: 'diamond'}];
const POS = [[112, 232], [292, 218], [474, 232], [660, 220], [200, 344], [386, 350], [572, 340], [752, 336], [112, 470], [296, 474]];
const NAMES = [
  ['Reception', 'HR Laptop', 'Payroll', 'Mail Server', 'Guest Wi-Fi', 'Help Desk', 'Sales Desk', 'CEO Laptop', 'Print Server', 'Meeting Room'],
  ['Backups', 'Source Code', 'Customer API', 'Web Store', 'Analytics', 'File Share', 'Login Portal', 'Load Balancer', 'Chat', 'DNS'],
  ['Loading Dock', 'Cameras', 'Conveyor', 'Robot Arm', 'Scanner', 'HVAC', 'Controller', 'Sensor Hub', 'Badge Reader', 'Safety System'],
  ['Storage', 'Patch Server', 'Hypervisor', 'Database', 'SIEM', 'Password Vault', 'Core Switch', 'Firewall', 'VPN', 'Domain Admin']];
export const NODES = NAMES.flatMap((ns, z) => ns.map((name, i) => ({name, zone: z, x: z % 2 ? W - POS[i][0] : POS[i][0], y: z > 1 ? H - POS[i][1] : POS[i][1]})));
const IN_ZONE = [[0, 1], [1, 2], [2, 3], [0, 4], [1, 4], [1, 5], [2, 5], [3, 6], [3, 7], [5, 6], [6, 7], [4, 8], [4, 9], [5, 9], [8, 9]];
export const LINKS = [...[0, 1, 2, 3].flatMap(z => IN_ZONE.map(([a, b]) => [z * 10 + a, z * 10 + b])),
  [3, 13], [7, 17], [23, 33], [27, 37], [8, 28], [9, 29], [18, 38], [19, 39]];
export const ADJ = NODES.map((_, n) => LINKS.filter(l => l.includes(n)).map(([a, b]) => a === n ? b : a));
export const STARTS = [7, 37, 17, 27];
