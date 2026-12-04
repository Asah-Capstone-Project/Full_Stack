"""Build editable draw.io and a common PDF/PNG layout; no application/data mutation."""
from pathlib import Path
from PIL import ImageFont
import json,re,html,xml.etree.ElementTree as ET
ROOT=Path(__file__).resolve().parents[2]; DOC=ROOT/'docs'; ACTIVE=DOC/'aktif'; OUT=DOC/'desain-v1.4'
SCHEMA=json.loads((OUT/'schema.json').read_text())
BG='FBF8F1'; INK='352721'; GOLD='BC8B2C'; MUTED='776A5F'; LINE='D8CDBA'; WHITE='FFFFFF'; GREEN='E6F0E6'; RED='F8E5DE'
FONT='/System/Library/Fonts/Supplemental/Arial.ttf'; BOLD='/System/Library/Fonts/Supplemental/Arial Bold.ttf'; MONO='/System/Library/Fonts/Menlo.ttc'
fonts={}
def measure(t,size=17,bold=False,mono=False):
 key=(size,bold,mono)
 if key not in fonts:fonts[key]=ImageFont.truetype(MONO if mono else BOLD if bold else FONT,int(size*2))
 return fonts[key].getlength(t)/2

def wrap(t,width,size=17,bold=False,mono=False):
 out=[]
 for paragraph in str(t).split('\n'):
  if mono:
   remaining=paragraph
   if not remaining:out.append('')
   while remaining:
    n=len(remaining)
    while n>1 and measure(remaining[:n],size,bold,mono)>width:n-=1
    out.append(remaining[:n]);remaining=remaining[n:]
   continue
  line=''
  for word in paragraph.split(' '):
   candidate=(line+' '+word).strip()
   if measure(candidate,size,bold,mono)>width and line:out.append(line);line=word
   else:line=candidate
   while measure(line,size,bold,mono)>width:
    n=len(line)
    while n>1 and measure(line[:n],size,bold,mono)>width:n-=1
    out.append(line[:n]);line=line[n:]
  out.append(line)
 return out

def clean(t):
 t=re.sub(r'\[([^\]]+)\]\([^)]*\)',r'\1',t)
 return t.replace('**','').replace('`','').replace('—','-').replace('–','-').replace('→','->').replace('×','x').replace('≤','<=').replace('≥','>=').replace('“','"').replace('”','"').replace('‘',"'").replace('’',"'").replace('−','-')

class Page:
 def __init__(self,n,title,subtitle,slug,w=1480,h=1000):
  self.n=n;self.title=title;self.slug=slug;self.w=w;self.h=h;self.shapes=[];self.nodes=[];self.edges=[]
  self.rect(0,0,w,h,BG);self.rect(0,0,12,h,GOLD)
  self.text(52,34,'BANANETTES / ASAH 2026 / BACKEND v1.4',14,True,GOLD)
  self.text(52,69,f'{n:02d}  {title}',32,True)
  self.paragraph(52,116,subtitle,w-104,17,color=MUTED)
  self.text(52,h-36,'A26-CS048  |  3 Desember 2026  |  Implementasi lokal; deployment v1.4 belum dijalankan',13,color=MUTED)
  self.text(w-95,h-36,f'{n:02d}/08',13,True,GOLD)
 def rect(self,x,y,w,h,fill=WHITE,stroke=None):self.shapes.append(dict(op='rect',x=x,y=y,w=w,h=h,fill=fill,**({'stroke':stroke} if stroke else {})))
 def text(self,x,y,t,size=17,bold=False,color=INK,mono=False):self.shapes.append(dict(op='text',x=x,y=y,text=clean(t),size=size,font='Menlo-Regular' if mono else 'Arial-BoldMT' if bold else 'ArialMT',color=color))
 def paragraph(self,x,y,t,w,size=17,bold=False,color=INK,mono=False):
  lines=wrap(clean(t),w,size,bold,mono)
  for i,line in enumerate(lines):self.text(x,y+i*size*1.35,line,size,bold,color,mono)
  return len(lines)*size*1.35
 def card(self,id,x,y,w,h,title,body='',fill=WHITE,size=18):
  self.nodes.append(dict(id=id,x=x,y=y,w=w,h=h,title=title,body=body,fill=fill,size=size))
  self.rect(x,y,w,h,fill,LINE);self.rect(x,y,5,h,GOLD)
  self.text(x+20,y+16,title,20,True)
  used=self.paragraph(x+20,y+53,body,w-40,size)
  assert used+65<=h,(id,used,h)
 def edge(self,source,target,points,label='',lx=None,ly=None,dashed=False):
  self.edges.append(dict(source=source,target=target,points=points,label=label,dashed=dashed))
  # Edges are in free corridors; labels are separate white-backed editable cells.
  self.shapes.append(dict(op='line',points=points,color=MUTED,width=2,arrow=True,dashed=dashed))
  if label:
   lx=lx if lx is not None else (points[0][0]+points[-1][0])/2
   ly=ly if ly is not None else (points[0][1]+points[-1][1])/2-23
   wid=measure(label,14)+12;self.rect(lx,ly,wid,22,BG);self.text(lx+6,ly+2,label,14,color=MUTED)
 def data(self):return dict(width=self.w,height=self.h,slug=self.slug,shapes=self.shapes)

pages=[]
p=Page(1,'Arsitektur sistem','Panah runtime menunjukkan arah permintaan. Jalur source, CI, dan deployment dipisahkan dari trafik owner.','01_arsitektur')
p.card('owner',52,220,220,170,'Owner','Browser\nLogin dan input data')
p.card('fe',350,220,285,170,'Frontend / Vercel','React + Vite\nToken owner; tampilan UI')
p.card('be',720,220,325,170,'Backend / Vercel','Express /api/v1\nJWT, Joi, SQL, adapter AE')
p.card('db',1130,220,295,170,'Neon PostgreSQL','5 tabel bisnis aktif\nRuntime: pooled connection')
p.card('ds',350,500,285,165,'Dataset DS','CSV/XLSX lengkap\n3 keluarga produk AE')
p.card('ae',720,500,325,165,'Layanan AE','Forecast + explanation\nTarget: HF Spaces\nLayanan final belum diuji')
p.card('notes',1130,500,295,165,'Batas server','Rahasia hanya di BE\nUpload saat ini 4 MiB\nChat AE masih 501')
p.edge('owner','fe',[[272,300],[350,300]],'UI',285,275)
p.edge('fe','be',[[635,300],[720,300]],'HTTPS',640,275)
p.edge('be','db',[[1045,300],[1130,300]],'SQL/TLS',1049,275)
p.edge('ds','fe',[[493,500],[493,390]],'Unggah via UI',500,425)
p.edge('be','ae',[[885,390],[885,500]],'HTTPS + API key',895,425)
p.rect(52,735,1373,160,'F0E9DC',LINE)
p.paragraph(75,752,'JALUR PENGEMBANGAN',400,15,True,color=GOLD)
p.paragraph(75,790,'GitHub source  ->  GitHub Actions: lint, migrasi, tes PostgreSQL dan HTTP',820,20,True)
p.paragraph(75,828,'Pengelola menjalankan migrasi dan deploy CLI ke proyek staging. Tidak digambarkan sebagai auto-deploy Git yang sudah aktif.',1290,17)
p.paragraph(52,170,'Plan awal: Render untuk BE. Pilihan Vercel pada pembahasan 28 November menargetkan opsi gratis; alasan khusus pembatalan Render belum terkonfirmasi.',1360,16,color=MUTED)
pages.append(p)
p=Page(2,'Alur utama pemakaian','Satu alur penjualan dipakai bersama oleh form, impor, dashboard, dan input model.','02_alur_utama')
p.card('login',60,205,330,140,'1. Login','Owner memperoleh JWT')
p.card('form',60,420,330,180,'2a. Input manual','Satu produk per tanggal\nProduksi boleh kosong')
p.card('import',60,675,330,180,'2b. Impor CSV/XLSX','Template atau format DS\nPemetaan AE + validasi')
p.card('sales',550,420,350,180,'3. Simpan penjualan','daily_sales\nDuplikat ditolak\nImpor satu transaksi')
p.card('dash',1060,205,350,170,'4a. Dashboard','Filter periode/produk\nGrafik, waste, evaluasi')
p.card('ready',1060,470,350,165,'4b. Cek riwayat','Default 7 tanggal/produk\nWindow 56 hari data terbaru')
p.card('result',550,720,350,170,'5. Prediksi dan histori','Forecast + penjelasan AE\nSimpan run dan item')
p.edge('login','form',[[225,345],[225,420]],'JWT',235,367)
p.edge('form','sales',[[390,510],[550,510]],'Validasi',420,485)
p.edge('import','sales',[[390,765],[470,765],[470,560],[550,560]],'Rekap',480,580)
p.edge('sales','dash',[[900,470],[980,470],[980,290],[1060,290]],'Query',985,325)
p.edge('sales','ready',[[900,550],[1060,550]],'Riwayat',940,525)
p.edge('ready','result',[[1235,635],[1235,805],[900,805]],'AE lalu simpan',1010,775)
pages.append(p)
p=Page(3,'Model data sederhana','Lima tabel bisnis. Hubungan menggunakan foreign key; satu induk dapat mempunyai nol atau banyak anak.','03_erd_sederhana')
p.card('users',60,210,330,150,'users','Akun owner\n1 akun mencatat banyak data')
p.card('products',60,610,330,150,'products','Master 3 keluarga\nNama, satuan, status aktif')
p.card('sales',570,210,340,180,'daily_sales','Rekap produk per tanggal\nTerjual, uang, produksi null\nFlag nol asumsi DS')
p.card('runs',1070,210,345,200,'prediction_runs','Permintaan prediksi\nStatus, snapshot, penjelasan\nSatu request_key unik')
p.card('items',570,610,340,180,'prediction_items','Hasil satu produk per run\nDemand dan rekomendasi')
p.edge('users','sales',[[390,280],[570,280]],'1 -> 0..N',425,250)
p.edge('users','runs',[[220,210],[220,175],[1245,175],[1245,210]],'requested_by: 1 -> 0..N',620,150)
p.edge('products','sales',[[390,665],[470,665],[470,350],[570,350]],'1 -> 0..N',405,500)
p.edge('products','items',[[390,710],[570,710]],'1 -> 0..N',425,680)
p.edge('runs','items',[[1245,410],[1245,710],[910,710]],'1 -> 0..N',1050,680)
p.paragraph(60,850,'Tanpa tabel tambahan: waste dihitung, dashboard di-query, insights dari JSON. Log impor lama berada di backend_archive; import_id baru hanya ID kelompok unggahan.',1350,20)
pages.append(p)
p=Page(4,'PDM lengkap','Diambil dari migrasi PostgreSQL v1.4. PK = primary key; FK = foreign key; ? = boleh NULL; GEN = dihitung database.','04_pdm_lengkap',1480,1300)
positions={'users':(55,220,360),'products':(55,640,360),'daily_sales':(550,220,400),'prediction_runs':(1030,220,400),'prediction_items':(550,850,400)}
heights={}
for name,table in SCHEMA['tables'].items():
 x,y,w=positions[name];body=[]
 fk={re.search(r'FOREIGN KEY \(([^)]+)\)',c['definition']).group(1) for c in table['constraints'] if c['type']=='f'}
 for col in table['columns']:
  typ=col['type'].replace('character varying','varchar').replace('timestamp with time zone','timestamptz').replace('boolean','bool').replace('integer','int')
  flag='PK ' if col['name']=='id' else 'FK ' if col['name'] in fk else ''
  null=' ?' if not col['required'] else ''
  gen=' GEN' if col['generated'] else ''
  body.append(f"{flag}{col['name']} : {typ}{null}{gen}")
 h=72+len(body)*24;heights[name]=h
 p.card(name,x,y,w,h,name,'\n'.join(body),size=15)
p.edge('users','daily_sales',[[415,310],[550,310]],'created_by',425,280)
p.edge('users','prediction_runs',[[235,220],[235,180],[1230,180],[1230,220]],'requested_by',690,153)
p.edge('products','daily_sales',[[415,710],[485,710],[485,565],[550,565]],'product_id',422,600)
p.edge('products','prediction_items',[[415,785],[475,785],[475,950],[550,950]],'product_id',420,895)
p.edge('prediction_runs','prediction_items',[[1030,600],[990,600],[990,1015],[950,1015]],'run_id',968,1040)
p.paragraph(1030,850,'UNIQUE',370,17,True,color=GOLD)
p.paragraph(1030,885,'Produk + tanggal penjualan\nRun + produk prediksi\nrequest_key\nSatu processing per target\nEmail/nama normalisasi',370,17)
p.paragraph(55,1000,'ARSIP',350,17,True,color=GOLD)
p.paragraph(55,1035,'backend_archive.sales_imports\nlegacy_v01\nBukan tabel aktif pada UI.\nimport_id bukan FK lagi.',360,16)
p.paragraph(55,1200,'View v_prediction_evaluation: hanya run sukses sebelum target; actual teramati, bukan nol asumsi. Detail CHECK, default dan indeks tersedia pada dokumen PDM.',1360,17)
pages.append(p)
p=Page(5,'Siklus status dan transaksi','Status persisten hanya untuk prediction_runs. Unggah tidak lagi mempunyai lifecycle pada tabel log.','05_siklus_status')
p.card('proc',75,240,330,160,'processing','Snapshot sudah disimpan\nMenunggu forecast + teks')
p.card('success',570,240,330,160,'succeeded','Item + penjelasan tersimpan\nSumber teks: ai / fallback',GREEN)
p.card('fail',1065,240,330,160,'failed','Kode error disimpan\nTidak ada item hasil',RED)
p.edge('proc','success',[[405,320],[570,320]],'Forecast valid',420,290)
p.edge('proc','fail',[[240,240],[240,190],[1230,190],[1230,240]],'Forecast gagal / pemulihan processing > 120 detik',590,160)
p.card('parse',75,610,330,170,'Baca dan validasi file','Cek header, nilai, produk\nAgregasi DS bila sesuai')
p.card('tx',570,610,330,170,'Transaksi impor','Cek duplikat + INSERT\nSemua hasil diproses bersama')
p.card('commit',1065,515,330,155,'COMMIT / 201','Seluruh hasil tersimpan\nRespons ringkasan unggah',GREEN)
p.card('rollback',1065,755,330,155,'ROLLBACK / error','Tidak ada hasil baru masuk\nBaris/kolom + request_id',RED)
p.edge('parse','tx',[[405,695],[570,695]],'Valid',460,665)
p.edge('tx','commit',[[900,660],[980,660],[980,590],[1065,590]],'Berhasil',981,560)
p.edge('tx','rollback',[[900,735],[980,735],[980,830],[1065,830]],'Gagal',990,800)
p.paragraph(75,445,'Explanation gagal bukan status failed: rekomendasi tetap disimpan dengan teks fallback. Replay request_key selesai mengembalikan run yang sama.',1320,19)
pages.append(p)
p=Page(6,'Halaman UI ke endpoint','Pemetaan kebutuhan FE; bukan klaim seluruh halaman FE sudah terhubung. Semua path berawalan /api/v1.','06_halaman_ke_endpoint',1480,1080)
rows=[('Login / identitas','POST /auth/login; GET /auth/me','users'),('Master pilihan produk','GET /products; GET /products/{id}','products'),('Data penjualan','GET/POST /sales; GET/PATCH/DELETE /sales/{id}','daily_sales + products'),('Unggah / template','GET /sales/template; POST /sales/imports','Transaksi daily_sales'),('Dashboard','GET /dashboard/summary; /sales-trend; /waste; /top-products','Agregasi daily_sales'),('Evaluasi / temuan / footer','GET /dashboard/prediction-evaluation; /insights; /last-update','View evaluasi + JSON + data terakhir'),('Minta prediksi / riwayat','GET /predictions/readiness; POST/GET /predictions; GET /predictions/{id}','prediction_runs + prediction_items'),('Asisten tambahan','POST /assistant/chat','Stateless; AE belum siap'),('Pemeriksaan teknis','GET /health; GET /health/ready','Liveness / koneksi database')]
for i,(screen,api,store) in enumerate(rows):
 y=195+i*86;p.rect(52,y,1375,80,WHITE if i%2==0 else 'F0E9DC',LINE)
 p.paragraph(70,y+12,screen,280,17,True)
 p.paragraph(380,y+12,api,660,16)
 p.paragraph(1070,y+12,store,335,16,color=MUTED)
pages.append(p)
p=Page(7,'Alur error saat meminta prediksi','Validasi input dan hasil AE tetap dipertahankan agar penyederhanaan tidak menyembunyikan kegagalan.','07_alur_error_prediksi',1480,1120)
p.card('req',65,200,330,140,'Permintaan owner','JWT + Idempotency-Key')
p.card('history',565,200,340,140,'Periksa data','Produk aktif + minimum 7\nUmur data diberi catatan')
p.card('blocked',1065,200,345,140,'Belum siap / 400','NO_ACTIVE_PRODUCTS atau\nINSUFFICIENT_HISTORY',RED)
p.card('forecast',565,455,340,160,'Panggil forecast','Timeout 30 detik\nMaksimal satu retry')
p.card('failed',1065,455,345,160,'Forecast gagal','502 / 503 / 504\nSimpan run failed',RED)
p.card('explain',565,755,340,160,'Panggil explanation','Timeout 20 detik\nTanpa retry')
p.card('done',65,755,330,160,'Simpan sukses / 201','Angka + teks AI/fallback\nSatu transaksi hasil',GREEN)
p.card('fallback',1065,755,345,160,'Teks fallback','Angka forecast tetap utuh\nexplanation_source=fallback',GREEN)
p.edge('req','history',[[395,270],[565,270]],'Key baru',435,240)
p.edge('history','blocked',[[905,270],[1065,270]],'Tidak cukup',925,240)
p.edge('history','forecast',[[735,340],[735,455]],'Siap',750,385)
p.edge('forecast','failed',[[905,530],[1065,530]],'Gagal / invalid',910,500)
p.edge('forecast','explain',[[735,615],[735,755]],'Valid',750,670)
p.edge('explain','done',[[565,820],[395,820]],'Teks valid',430,790)
p.edge('explain','fallback',[[905,835],[1065,835]],'Gagal',955,805)
p.edge('fallback','done',[[1235,915],[1235,985],[230,985],[230,915]],'Teks cadangan',650,958)
p.paragraph(65,470,'KEY BERULANG',330,17,True,color=GOLD)
p.paragraph(65,510,'Run selesai: 200 replay\nMasih processing: 409\nTidak memanggil AE ulang',350,18)
p.paragraph(65,1030,'Batas bersama maksimal 90 detik; body AE maksimal 256 KiB setelah dekompresi. Kegagalan explanation tidak membuang rekomendasi valid.',1350,17)
pages.append(p)
p=Page(8,'Chat opsional dan batas intent','Kerangka AE masih mengembalikan 501. Gateway backend memetakannya menjadi 503; fitur belum dianggap selesai.','08_chat_opsional')
p.card('ui',65,230,330,180,'UI asisten','message (1-1.000 karakter)\nintent opsional\nJWT owner')
p.card('be',565,230,340,180,'Gateway backend','contract_version: 1\ncontext: {}\nTidak menyimpan percakapan')
p.card('ae',1065,230,345,180,'AE /assistant/chat','Jawaban + sumber + intent\nNavigasi opsional\nImplementasi final diperlukan')
p.edge('ui','be',[[395,315],[565,315]],'POST',455,285)
p.edge('be','ae',[[905,315],[1065,315]],'/v1/assistant/chat',915,285)
p.card('intents',65,540,630,290,'Batas intent','prediction: pertanyaan/arah halaman prediksi\nsales: penjualan dan cara mencatat\nsystem_guide: panduan aplikasi\nother: ambigu atau di luar lingkup; klarifikasi/penolakan terarah. Bukan jawaban umum bebas.',size=19)
p.card('limits',775,540,635,290,'Yang harus jelas sebelum diaktifkan','Backend baru memvalidasi bentuk respons dan route. Kebenaran jawaban harus ditangani AE. Context kosong tidak menyediakan data usaha otomatis. Jangan mengarang angka penjualan/prediksi. Tidak ada tabel chat atau migrasi chat baru.',size=19)
p.paragraph(65,875,'Route yang diizinkan: /prediksi, /dashboard, /data-penjualan, /riwayat-prediksi, /panduan. Konten chat tetap dalam scope SPK Bananettes.',1335,18)
pages.append(p)

# Editable draw.io: shared geometry and editable text, not a raster pasted into a page.
mx=ET.Element('mxfile',host='app.diagrams.net',modified='2026-12-03T00:00:00Z',agent='Bananettes documentation',version='1.4')
for p in pages:
 d=ET.SubElement(mx,'diagram',id=p.slug,name=f'{p.n} {p.title}');model=ET.SubElement(d,'mxGraphModel',dx=str(p.w),dy=str(p.h),grid='1',gridSize='10',page='1',pageScale='1',pageWidth=str(p.w),pageHeight=str(p.h),background='#'+BG)
 root=ET.SubElement(model,'root');ET.SubElement(root,'mxCell',id='0');ET.SubElement(root,'mxCell',id='1',parent='0')
 for node in p.nodes:
  group=ET.SubElement(root,'mxCell',id='g_'+node['id'],value='',style='group;collapsible=0;',vertex='1',connectable='1',parent='1')
  ET.SubElement(group,'mxGeometry',x=str(node['x']),y=str(node['y']),width=str(node['w']),height=str(node['h']),attrib={'as':'geometry'})
 # Every visible primitive is editable. Cards are groups; model notes stay text.
 for idx,a in enumerate(p.shapes):
  if idx==0:continue  # Page background is supplied by mxGraphModel.
  cid=f's{idx}'
  if a['op']=='line':
   cell=ET.SubElement(root,'mxCell',id=cid,value='',style=f"edgeStyle=none;rounded=0;endArrow={'block' if a.get('arrow') else 'none'};strokeColor=#{a['color']};strokeWidth={a['width']};dashed={int(a.get('dashed',False))};",edge='1',parent='1')
   edge=next((edge for edge in p.edges if edge['points']==a['points']),None)
   if edge:
    source=next(node for node in p.nodes if node['id']==edge['source']);target=next(node for node in p.nodes if node['id']==edge['target'])
    cell.set('source','g_'+source['id']);cell.set('target','g_'+target['id'])
    sx,sy=a['points'][0];tx,ty=a['points'][-1]
    cell.set('style',cell.get('style')+f"exitX={(sx-source['x'])/source['w']};exitY={(sy-source['y'])/source['h']};entryX={(tx-target['x'])/target['w']};entryY={(ty-target['y'])/target['h']};exitPerimeter=0;entryPerimeter=0;")
   geo=ET.SubElement(cell,'mxGeometry',relative='1',attrib={'as':'geometry'});pts=a['points']
   ET.SubElement(geo,'mxPoint',x=str(pts[0][0]),y=str(pts[0][1]),attrib={'as':'sourcePoint'})
   ET.SubElement(geo,'mxPoint',x=str(pts[-1][0]),y=str(pts[-1][1]),attrib={'as':'targetPoint'})
   if len(pts)>2:
    array=ET.SubElement(geo,'Array',attrib={'as':'points'})
    for x,y in pts[1:-1]:ET.SubElement(array,'mxPoint',x=str(x),y=str(y))
  else:
   if a['op']=='rect':style=f"rounded=0;fillColor=#{a['fill']};strokeColor={'#'+a['stroke'] if a.get('stroke') else 'none'};";value='';w=a['w'];h=a['h']
   else:
    style=f"text;html=0;align=left;verticalAlign=top;whiteSpace=wrap;overflow=visible;spacing=0;fontColor=#{a['color']};fontFamily={'Menlo' if 'Menlo' in a['font'] else 'Arial'};fontSize={a['size']};fontStyle={int('Bold' in a['font'])};"
    value=a['text'];w=max(20,measure(value,a['size'],'Bold' in a['font'],'Menlo' in a['font'])+12);h=a['size']*1.4
   owner=next((node for node in p.nodes if a['x']>=node['x'] and a['y']>=node['y'] and a['x']+w<=node['x']+node['w']+1 and a['y']+h<=node['y']+node['h']+1),None)
   parent='g_'+owner['id'] if owner else '1'
   xx=a['x']-(owner['x'] if owner else 0); yy=a['y']-(owner['y'] if owner else 0)
   cell=ET.SubElement(root,'mxCell',id=cid,value=value,style=style,vertex='1',parent=parent,connectable='0')
   ET.SubElement(cell,'mxGeometry',x=str(xx),y=str(yy),width=str(w),height=str(h),attrib={'as':'geometry'})
ET.indent(mx);ET.ElementTree(mx).write(OUT/'diagram/Bananettes_Backend_v1.4.drawio',encoding='utf-8',xml_declaration=True)

# Complete physical model from the introspected schema, including checks and indexes.
md=['# PDM Backend Bananettes v1.4','','3 Desember 2026. Struktur diambil dari delapan migrasi pada database PostgreSQL lokal sementara; database tersebut dibersihkan setelah ekspor. Lima tabel berikut adalah tabel bisnis aktif.','', '![PDM lengkap](../desain-v1.4/diagram/png/04_pdm_lengkap.png)','','PK = primary key; FK = foreign key. Semua FK aktif memakai ON DELETE RESTRICT. import_id merupakan ID kelompok, bukan FK ke tabel log.','']
for name,t in SCHEMA['tables'].items():
 md+=['## '+name,'','| Kolom | Tipe PostgreSQL | Nullable | Default / generated |','|---|---|---|---|']
 for c in t['columns']:
  expr=(c['default_expression'] or '-').replace('|','\\|')
  md.append(f"| {c['name']} | {c['type']} | {'Tidak' if c['required'] else 'Ya'} | {'GENERATED: ' if c['generated'] else ''}{expr} |")
 md+=['','Constraint:','']+[f"- `{c['name']}`: `{c['definition']}`" for c in t['constraints']]
 md+=['','Indeks:','']+[f"- `{i['definition']}`" for i in t['indexes']]+['']
md+=['## View evaluasi dan arsip','','`v_prediction_evaluation` memilih satu run sukses terbaru per target/produk yang selesai sebelum tanggal target WITA. Join penjualan hanya data actual teramati (`NOT is_inferred_zero`). Penjualan belum tercatat tetap NULL; aktual nol masuk MAE tetapi tidak MAPE.','','`backend_archive.sales_imports` menyimpan log lama. `legacy_v01` mempertahankan data versi awal. Keduanya tidak menjadi tabel bisnis aktif. pgmigrations hanya pencatat migrasi. Tidak ada tabel chat, waste atau dashboard baru.','','## Aturan bisnis utama','','- Satu produk per tanggal penjualan. Angka negatif ditolak. Terjual tidak melebihi produksi jika produksi diketahui.','- Produksi boleh NULL; generated waste ikut NULL. Tidak diisi dengan produksi rekaan.','- Flag is_inferred_zero hanya boleh true ketika sold=0, amount=0 dan produksi NULL.','- request_key unik dan hanya satu processing per target; satu item per run/produk.','- Trigger updated_at berlaku pada users, products, daily_sales.','- Identitas/nama produk dan snapshot input menjaga riwayat prediksi.','', 'Sumber: backend/sql/Bananettes_Schema.sql + migrasi produksi opsional v1.3 + migrasi penyederhanaan v1.4. SQL baseline lama tidak diganti; gunakan npm run migrate up.']
(ACTIVE/'PDM_BACKEND_v1.4.md').write_text('\n'.join(md)+'\n')

# Readable PDF from Markdown with automatic page breaks and table-cell wrapping.
def pdf_document(path,title):
 raw=path.read_text(); pages=[]; p=None; y=0; W=595;H=842;margin=43;content=W-margin*2
 def newpage():
  nonlocal p,y
  p=dict(width=W,height=H,shapes=[]);pages.append(p);y=60
  p['shapes'] += [dict(op='rect',x=0,y=0,w=W,h=H,fill=WHITE),dict(op='rect',x=margin,y=35,w=content,h=2,fill=GOLD),dict(op='text',x=margin,y=20,text='BANANETTES / BACKEND v1.4',font='Arial-BoldMT',size=9,color=GOLD)]
 def rect(x,yy,w,h,fill):p['shapes'].append(dict(op='rect',x=x,y=yy,w=w,h=h,fill=fill))
 def text(x,yy,t,size=10,bold=False,mono=False,color=INK):p['shapes'].append(dict(op='text',x=x,y=yy,text=clean(t),size=size,font='Menlo-Regular' if mono else 'Arial-BoldMT' if bold else 'ArialMT',color=color))
 def room(h):
  if y+h>H-50:newpage()
 newpage();lines=raw.splitlines();i=0;code=False
 while i<len(lines):
  line=lines[i];i+=1
  if line.startswith('```'):code=not code;y+=6;continue
  if not line.strip():y+=4;continue
  if line.startswith('!['):continue
  if line.startswith('|') and not code:
   rows=[line]
   while i<len(lines) and lines[i].startswith('|'):rows.append(lines[i]);i+=1
   cells=[[clean(c.strip()) for c in r.strip().strip('|').split('|')] for r in rows if not re.match(r'^\|[\s:|\-]+\|$',r)]
   n=max(map(len,cells));weights=[1]*n
   if n==2:weights=[.32,.68]
   elif n==3:weights=[.23,.28,.49]
   elif n==4:weights=[.27,.18,.12,.43]
   elif n==5:weights=[.12,.3,.12,.12,.34]
   widths=[content*v/sum(weights) for v in weights]
   def rowout(c,rownum):
    nonlocal y
    txt=[wrap(c[j] if j<len(c) else '',widths[j]-12,8.5,rownum==0) for j in range(n)]
    h=max(map(len,txt))*11.5+12
    if y+h>H-50:
     newpage()
     if rownum>0:rowout(cells[0],0)
    rect(margin,y,content,h,'F0E9DC' if rownum==0 else ('FAF8F3' if rownum%2==0 else WHITE))
    xx=margin
    for j,ts in enumerate(txt):
     for k,t in enumerate(ts):text(xx+6,y+6+k*11.5,t,8.5,rownum==0)
     xx+=widths[j]
    y+=h
   for ri,c in enumerate(cells):rowout(c,ri)
   y+=8;continue
  heading=re.match(r'^(#{1,3})\s+(.*)',line)
  if heading:
   level=len(heading[1]);size={1:23,2:16,3:12}[level];t=heading[2]
   wrapped=wrap(clean(t),content,size,True);room(len(wrapped)*size*1.3+60);y+=8
   for t in wrapped:text(margin,y,t,size,True);y+=size*1.3
   y+=8;continue
  mono=code;size=8 if code else 10.2;leading=11 if code else 14.3
  textline=line if code else re.sub(r'^- ','• ',line)
  for t in wrap(clean(textline),content-14 if code else content,size,False,mono):
   room(leading+4)
   if code:rect(margin,y-1,content,leading+1,'F3F1ED')
   text(margin+7 if code else margin,y,t,size,mono=mono);y+=leading
  if not code:y+=3
 for n,p in enumerate(pages,1):
  p['shapes'].append(dict(op='text',x=margin,y=H-29,text=f'{title}  |  {n}/{len(pages)}',font='ArialMT',size=8,color=MUTED))
 return pages

# Error documentation from the same catalog as the backend.
cat=json.loads((ROOT/'backend/data/error-codes.json').read_text())
errors=['# Daftar kode error v1.4','','Acuan bersama FE/BE. Pesan error utama tidak berubah; aturan minimum riwayat, log impor dan format DS telah disesuaikan.','','## Error HTTP','','| Kode | HTTP | Kondisi | Tindakan FE |','|---|---|---|---|']
errors += [f"| {r['code']} | {r['http']} | {r['when']} | {r['frontend_action']} |" for r in cat['http_errors']]
errors += ['','## Detail validasi','','| Kode | Kondisi | Pesan |','|---|---|---|']+[f"| {r['code']} | {r['when']} | {r['message']} |" for r in cat['detail_codes']]
errors += ['','## Kode tersimpan pada run','','| Kolom | Kode | Arti |','|---|---|---|']+[f"| {r['column']} | {r['code']} | {r['meaning']} |" for r in cat['stored_codes']]
errors += ['','Kode endpoint dan envelope lengkap tersedia di kode_error.json serta Kontrak_API_v1.4.md. Error global RATE_LIMITED, ROUTE_NOT_FOUND dan INTERNAL_ERROR tetap berlaku. Log impor aktif tidak disimpan; request_id dan import_id (jika tersedia) hanya identitas diagnosis/kelompok.']
(ACTIVE/'KODE_ERROR_v1.4.md').write_text('\n'.join(errors)+'\n')
jobs=[dict(file=str(OUT/'pdf/01_Diagram_Backend_v1.4.pdf'),title='Diagram Backend Bananettes v1.4',png_dir=str(OUT/'diagram/png'),pages=[p.data() for p in pages])]
for fn,title,target in [('PDM_BACKEND_v1.4.md','PDM Backend v1.4','02_PDM_Backend_v1.4.pdf'),('ARSITEKTUR_BACKEND_v1.4.md','Arsitektur Backend v1.4','03_Arsitektur_Backend_v1.4.pdf'),('Kontrak_API_v1.4.md','Kontrak API v1.4','04_Kontrak_API_v1.4.pdf'),('KODE_ERROR_v1.4.md','Kode error v1.4','05_Kode_Error_v1.4.pdf')]:
 jobs.append(dict(file=str(OUT/'pdf'/target),title=title,pages=pdf_document(ACTIVE/fn,title)))
Path('/tmp/bananettes-doc-jobs.json').write_text(json.dumps(jobs,ensure_ascii=False))
print('Draw.io 8 halaman; spesifikasi PDF/PNG siap:',[(j['title'],len(j['pages'])) for j in jobs])
