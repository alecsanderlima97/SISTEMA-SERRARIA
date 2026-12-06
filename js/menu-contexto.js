// Menu de botão direito reutilizável.
// Uso: window.abrirMenuContexto(event, [{ rotulo, icone, acao, perigo, desativado }, { separador: true }, ...])
(function () {
    let menu = null;
    let focoAnterior = null;

    function fechar() {
        if (!menu) return;
        menu.remove();
        menu = null;
        document.removeEventListener('mousedown', foraClique, true);
        document.removeEventListener('keydown', teclas, true);
        window.removeEventListener('scroll', fechar, true);
        window.removeEventListener('resize', fechar);
        if (focoAnterior && typeof focoAnterior.focus === 'function') { try { focoAnterior.focus(); } catch (_) { /* ok */ } }
    }
    function foraClique(e) { if (menu && !menu.contains(e.target)) fechar(); }
    function botoes() { return menu ? [...menu.querySelectorAll('button:not([disabled])')] : []; }
    function teclas(e) {
        if (!menu) return;
        const lista = botoes();
        const i = lista.indexOf(document.activeElement);
        if (e.key === 'Escape') { e.preventDefault(); fechar(); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); lista[(i + 1) % lista.length]?.focus(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); lista[(i - 1 + lista.length) % lista.length]?.focus(); }
        else if (e.key === 'Tab') { fechar(); }
    }

    window.fecharMenuContexto = fechar;
    window.abrirMenuContexto = function (event, itens = []) {
        fechar();
        if (event?.preventDefault) event.preventDefault();
        focoAnterior = document.activeElement;
        menu = document.createElement('div');
        menu.className = 'orq-menu-contexto';
        menu.setAttribute('role', 'menu');
        itens.forEach(it => {
            if (it.separador) { const hr = document.createElement('div'); hr.className = 'orq-menu-sep'; hr.setAttribute('role', 'separator'); menu.appendChild(hr); return; }
            const b = document.createElement('button');
            b.type = 'button';
            b.setAttribute('role', 'menuitem');
            b.className = it.perigo ? 'perigo' : '';
            b.disabled = Boolean(it.desativado);
            b.innerHTML = `<i class="fa-solid ${it.icone || 'fa-circle'}" aria-hidden="true"></i><span></span>`;
            b.querySelector('span').textContent = it.rotulo || '';
            b.addEventListener('click', () => { fechar(); try { it.acao?.(); } catch (err) { console.error(err); } });
            menu.appendChild(b);
        });
        document.body.appendChild(menu);
        const x = event?.clientX ?? 20, y = event?.clientY ?? 20;
        const r = menu.getBoundingClientRect();
        menu.style.left = `${Math.max(8, Math.min(x, window.innerWidth - r.width - 8))}px`;
        menu.style.top = `${Math.max(8, Math.min(y, window.innerHeight - r.height - 8))}px`;
        document.addEventListener('mousedown', foraClique, true);
        document.addEventListener('keydown', teclas, true);
        window.addEventListener('scroll', fechar, true);
        window.addEventListener('resize', fechar);
        botoes()[0]?.focus();
    };
})();
