const card=p=>`
<article style="cursor:pointer;">
  <a href="/post/${p.id}"
     style="display:block;text-decoration:none;color:inherit;">

    ${p.image?`
    <img src="${esc(p.image)}"
         alt="${esc(p.title)}"
         style="width:100%;border-radius:12px;">
    `:''}

    <small>${cats[p.category]}</small>

    <h3>${esc(p.title)}</h3>

    <p>${esc(p.summary)}</p>

  </a>
</article>`;
