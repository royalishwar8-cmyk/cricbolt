import {createClient} from '@supabase/supabase-js';
import DOMPurify from 'dompurify';
import './style.css';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const db = url && key ? createClient(url,key) : null;
const root = document.querySelector('#app');

const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({
  '&':'&amp;',
  '<':'&lt;',
  '>':'&gt;',
  '"':'&quot;',
  "'":'&#39;'
}[c]));

const cats = {
  'today-match':'Today Match',
  'cricket-news':'Cricket News',
  'india-schedule':'India Schedule',
  'nepal-schedule':'Nepal Schedule'
};

let country='india', posts=[], edit=null;

const icons=[
  'M3 10l9-7 9 7v11H3z M9 21v-8h6v8',
  'M8 3h8v8a4 4 0 0 1-8 0z M8 5H3v3a5 5 0 0 0 5 5 M16 5h5v3a5 5 0 0 1-5 5 M12 15v5 M8 21h8',
  'M4 4h16v16H4z M7 8h10 M7 12h10 M7 16h6',
  'M3 5h18v16H3z M7 2v6 M17 2v6 M3 10h18'
];

const nav=()=>`<nav>${['/','/today-match','/news','/schedule'].map((p,i)=>`
<a class="${location.pathname===p?'active':''}" href="${p}">
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">
<path d="${icons[i]}"/>
</svg>
${['Home','Today Match','News','Schedule'][i]}
</a>`).join('')}</nav>`;

function shell(html,admin=false){
  root.innerHTML=`
  <header>
    <h1>🏏 CRICBOLT</h1>
    ${admin?'<a href="/">Website</a>':''}
  </header>
  <main>${html}</main>
  ${admin?'':nav()}`;
}

const card=p=>`
<article>
  ${p.image?`<img src="${esc(p.image)}" alt="${esc(p.title)}">`:''}
  <small>${cats[p.category]}</small>
  <h3>${esc(p.title)}</h3>
  <p>${esc(p.summary)}</p>
  <a href="/post/${p.id}">View Details ↗</a>
</article>`;

const list=c=>posts.filter(p=>p.category===c)
.map(card).join('')||'<p>No published posts yet.</p>';

const shortcuts=()=>`
<div class="grid">
  <button class="country" id="india">
    🇮🇳<h3>India</h3>Cricket Schedule
  </button>
  <button class="country nepal" id="nepal">
    🇳🇵<h3>Nepal</h3>Cricket Schedule
  </button>
</div>`;

function bindCountry(home=false){
  for(const c of ['india','nepal']){
    document.getElementById(c)?.addEventListener('click',()=>{
      if(home){
        location.href='/schedule?country='+c;
      }else{
        country=c;
        publicPage();
      }
    });
  }
}

/* VOTING POLL - NO TIME LIMIT */

async function poll(post){
  if(!post||!db)return;

  const {data:p}=await db.from('polls')
    .select('*')
    .eq('post_id',post.id)
    .maybeSingle();

  if(!p)return;

  const {data:r,error}=await db.rpc('poll_totals',{
    pid:p.id
  });

  const a=Number(r?.[0]?.a||0);
  const b=Number(r?.[0]?.b||0);
  const n=a+b;
  const percent=n?Math.round(a/n*100):0;
  const closed=!p.enabled;

  const el=document.querySelector('#poll');
  if(!el)return;

  el.innerHTML=`
  <section class="panel">
    <h2>🏆 ${esc(p.question)}</h2>

    <div class="grid">
      <button id="vote1" ${closed?'disabled':''}>
        ${esc(p.team_a)} · ${n?percent:0}%
      </button>

      <button class="nepal" id="vote2" ${closed?'disabled':''}>
        ${esc(p.team_b)} · ${n?100-percent:0}%
      </button>
    </div>

    <p>
      ${error?'Results unavailable':n+' total votes'}
      ${closed?' · Voting closed':''}
    </p>

    <div class="bar">
      <span style="width:${percent}%"></span>
    </div>

    <p id="vote-msg"></p>
  </section>`;

  for(let i=1;i<=2;i++){
    document.querySelector('#vote'+i).onclick=async()=>{
      let {data:{session}}=await db.auth.getSession();

      if(!session){
        const {error}=await db.auth.signInAnonymously();

        if(error){
          document.querySelector('#vote-msg').textContent=error.message;
          return;
        }
      }

      const {error}=await db.rpc('cast_vote',{
        pid:p.id,
        choice:i
      });

      if(error){
        document.querySelector('#vote-msg').textContent=error.message;
      }else{
        await poll(post);
        document.querySelector('#vote-msg').textContent='Vote recorded!';
      }
    };
  }
}

/* PUBLIC WEBSITE */

function publicPage(){

  const path=location.pathname;

  let html=!db
    ?'<p class="notice">Setup required: connect Supabase to publish content.</p>'
    :'';

  if(path==='/'){

    const match=posts.find(p=>p.category==='today-match'&&p.featured)
      ||posts.find(p=>p.category==='today-match');

    html+='<h2>Today Match</h2>'
      +(match?card(match):'<p>No match published yet.</p>')
      +'<div id="poll"></div>'
      +shortcuts()
      +'<h2>Latest Cricket News</h2>'
      +list('cricket-news');

    shell(html);
    bindCountry(true);
    poll(match);

  }else if(path==='/schedule'){

    shell(
      html
      +'<h2>Cricket Schedule</h2>'
      +shortcuts()
      +`<h2>${country==='india'?'India & India A':'Nepal'}</h2>`
      +list(country+'-schedule')
    );

    bindCountry();

  }else if(path.startsWith('/post/')){

    const p=posts.find(p=>p.id===path.split('/')[2]);

    shell(html+(p?`
      <article>
        <h2>${esc(p.title)}</h2>
        ${p.image?`<img src="${esc(p.image)}">`:''}
        <iframe id="content" sandbox title="Article"></iframe>
      </article>
      <div id="poll"></div>
    `:'<p>Post not found.</p>'));

    if(p){
      document.querySelector('#content').srcdoc=
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        +'<style>body{font:16px system-ui;overflow-wrap:anywhere}img{max-width:100%}</style>'
        +DOMPurify.sanitize(p.content,{
          ADD_TAGS:['style'],
          FORBID_TAGS:['form','iframe','object','embed']
        });

      poll(p);
    }

  }else if(path==='/news'||path==='/today-match'){

    shell(
      html
      +'<h2>'
      +(path==='/news'?'Cricket News':'Today Match')
      +'</h2>'
      +list(path==='/news'?'cricket-news':'today-match')
    );

  }else{

    shell('<h2>Page not found</h2><a href="/">Home</a>');

  }
}

/* ADMIN PANEL */

async function admin(){

  if(!db){
    shell(
      '<h2>Admin setup required</h2><p>Configure Supabase using README.md.</p>',
      true
    );
    return;
  }

  const {data:{session}}=await db.auth.getSession();

  const {data:isAdmin}=session
    ?await db.rpc('is_admin')
    :{data:false};

  if(!isAdmin){

    shell(`
      <h2>Admin Login</h2>

      <form id="login">
        <label>Email
          <input name="email" type="email" required>
        </label>

        <label>Password
          <input name="password" type="password" required>
        </label>

        <button>Login</button>
      </form>

      <p id="msg"></p>
    `,true);

    document.querySelector('#login').onsubmit=async e=>{

      e.preventDefault();

      const f=new FormData(e.target);

      const {error}=await db.auth.signInWithPassword({
        email:f.get('email'),
        password:f.get('password')
      });

      if(error){
        document.querySelector('#msg').textContent=error.message;
      }else{

        const {data}=await db.rpc('is_admin');

        if(data){
          admin();
        }else{
          document.querySelector('#msg').textContent=
            'Account is not an authorized admin.';
        }
      }
    };

    return;
  }

  const {data:all}=await db.from('posts')
    .select('*')
    .order('created_at',{ascending:false});

  const {data:polls}=await db.from('polls').select('*');

  const p=edit||{};

  shell(`

  <div class="actions">
    <h2>Admin Dashboard</h2>
    <button id="logout">Logout</button>
  </div>

  <section class="panel">

    <h2>${edit?'Edit':'Add New'} Post</h2>

    <form id="postform">

      <label>Title
        <input name="title" required value="${esc(p.title)}">
      </label>

      <label>Category
        <select name="category">
          ${Object.entries(cats).map(([k,v])=>`
          <option value="${k}" ${p.category===k?'selected':''}>
            ${v}
          </option>`).join('')}
        </select>
      </label>

      <label>Featured image URL
        <input name="image" type="url" value="${esc(p.image)}">
      </label>

      <label>Or upload image
        <input type="file" name="file" accept="image/*">
      </label>

      <label>Summary
        <input name="summary" value="${esc(p.summary)}">
      </label>

      <label>HTML + CSS content
        <textarea name="content">${esc(p.content)}</textarea>
      </label>

      <label>
        <input style="width:auto" type="checkbox" name="featured"
        ${p.featured?'checked':''}>
        Feature on Home
      </label>

      <button name="status" value="draft">Save Draft</button>

      <button name="status" value="published">Publish</button>

    </form>

    <p id="msg"></p>

  </section>

  <h2>All Posts</h2>

  ${(all||[]).map(x=>`

    <article>

      <h3>${esc(x.title)}</h3>

      <p>${esc(x.status)} · ${cats[x.category]}</p>

      <div class="actions">

        <button data-edit="${x.id}">Edit</button>

        <button data-delete="${x.id}">Delete</button>

      </div>

    </article>

  `).join('')}

  <section class="panel">

    <h2>Voting Polls</h2>

    <form id="pollform">

      <label>Match
        <select name="post_id" required>

          ${(all||[])
          .filter(x=>x.category==='today-match')
          .map(x=>`
            <option value="${x.id}">
              ${esc(x.title)}
            </option>
          `).join('')}

        </select>
      </label>

      <label>Question
        <input name="question" value="Who Will Win Today?" required>
      </label>

      <label>Team 1
        <input name="team_a" required>
      </label>

      <label>Team 2
        <input name="team_b" required>
      </label>

      <button>Create Poll</button>

    </form>

    <p id="pollmsg"></p>

    ${(polls||[]).map(x=>`

      <p>
        ${esc(x.team_a)} vs ${esc(x.team_b)}

        <button data-toggle="${x.id}">
          ${x.enabled?'Close':'Enable'}
        </button>
      </p>

    `).join('')}

  </section>

  `,true);

  /* LOGOUT */

  document.querySelector('#logout').onclick=async()=>{
    await db.auth.signOut();
    location.reload();
  };

  /* CREATE OR EDIT POST */

  document.querySelector('#postform').onsubmit=async e=>{

    e.preventDefault();

    const f=new FormData(e.target);
    const msg=document.querySelector('#msg');

    let image=f.get('image');
    const file=f.get('file');

    if(file.size){

      const path=crypto.randomUUID()+'-'
        +file.name.replace(/[^a-zA-Z0-9.]/g,'_');

      const {error}=await db.storage
        .from('images')
        .upload(path,file);

      if(error){
        msg.textContent=error.message;
        return;
      }

      image=db.storage.from('images')
        .getPublicUrl(path).data.publicUrl;
    }

    const row={
      title:f.get('title'),
      category:f.get('category'),
      image,
      summary:f.get('summary'),
      content:f.get('content'),
      featured:f.has('featured'),
      status:e.submitter.value
    };

    const {error}=edit
      ?await db.from('posts').update(row).eq('id',edit.id)
      :await db.from('posts').insert(row);

    if(error){
      msg.textContent=error.message;
    }else{
      edit=null;
      admin();
    }
  };

  /* EDIT POST */

  document.querySelectorAll('[data-edit]').forEach(b=>{

    b.onclick=()=>{

      edit=all.find(x=>x.id===b.dataset.edit);

      admin();

      window.scrollTo(0,0);
    };
  });

  /* DELETE POST */

  document.querySelectorAll('[data-delete]').forEach(b=>{

    b.onclick=async()=>{

      if(confirm('Delete post?')){

        const {error}=await db.from('posts')
          .delete()
          .eq('id',b.dataset.delete);

        if(error){
          alert(error.message);
        }else{
          admin();
        }
      }
    };
  });

  /* CREATE VOTING POLL WITHOUT TIME */

  document.querySelector('#pollform').onsubmit=async e=>{

    e.preventDefault();

    const f=Object.fromEntries(new FormData(e.target));

    f.enabled=true;

    const {error}=await db.from('polls').insert(f);

    if(error){

      document.querySelector('#pollmsg').textContent=error.message;

    }else{

      admin();

    }
  };

  /* MANUAL VOTING ON / OFF */

  document.querySelectorAll('[data-toggle]').forEach(b=>{

    b.onclick=async()=>{

      const x=polls.find(x=>x.id===b.dataset.toggle);

      const {error}=await db.from('polls')
        .update({enabled:!x.enabled})
        .eq('id',x.id);

      if(error){
        alert(error.message);
      }else{
        admin();
      }
    };
  });
}

/* START APPLICATION */

country=new URLSearchParams(location.search)
  .get('country')==='nepal'?'nepal':'india';

if(location.pathname.startsWith('/admin')){

  admin();

}else{

  if(db){

    const {data,error}=await db.from('posts')
      .select('*')
      .eq('status','published')
      .order('created_at',{ascending:false});

    posts=data||[];

    if(error)console.error(error);
  }

  publicPage();
}
