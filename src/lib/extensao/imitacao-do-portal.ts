// Imitação da tela "Cadastrar proposta" do Compras.gov.br, montada a partir do mapa em
// docs/COMPRASGOV-TELAS.md. Serve aos testes da extensão: nenhum teste acessa o portal.
// Os valores são inventados.

export type ItemDaImitacao = {
  numero: number;
  nome: string;
  /** Valor salvo no portal ("89,9900"), ou nada quando o item ainda não tem proposta. */
  meuValor?: string;
  /** Formulário aberto, com o que está nos campos. */
  aberto?: { quantidade: string; valor: string; marca: string; modelo: string };
};

const escapar = (texto: string) => texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

export function cartaoDaImitacao(item: ItemDaImitacao): string {
  const situacao = item.meuValor
    ? `<div class="meu-valor"><span>Meu valor (unitário)</span> <strong>R$ ${item.meuValor}</strong></div>`
    : `<span data-test="situacao-item">Proposta não cadastrada</span>`;
  const formulario = item.aberto
    ? `<div class="formulario">
        <p>Descrição detalhada: ${escapar(item.nome)} conforme o catálogo</p>
        <label>Quantidade ofertada <input type="text" data-test="input-quantidade-ofertada" maxlength="12" value="${escapar(item.aberto.quantidade)}"></label>
        <small>Mínimo: 1</small>
        <label>Valor unitário (R$) <input type="text" data-test="input-valor-proposta" maxlength="18" value="${escapar(item.aberto.valor)}"></label>
        <p>Valor total <b>R$ 0,00</b></p>
        <label>Marca/Fabricante <input type="text" data-test="input-marca-fabricante" maxlength="50" placeholder="digite a marca e o fabricante" value="${escapar(item.aberto.marca)}"></label>
        <label>Modelo/Versão <input type="text" data-test="input-modelo-versao" maxlength="50" placeholder="digite o modelo/versão" value="${escapar(item.aberto.modelo)}"></label>
        <button class="br-button" type="button">Desfazer alterações</button>
        <button class="br-button" type="button">Salvar</button>
      </div>`
    : "";
  return `<div class="cp-item">
    <div class="cabecalho">
      <div class="titulo"><span>${item.numero}</span><span>${escapar(item.nome)}</span><a class="cp-apelido-item">&lt; apelido &gt;</a></div>
      <span class="selo">Sem benefícios ME/EPP</span>
      <dl>
        <div><dt>Quantidade solicitada</dt><dd>120</dd></div>
        <div><dt>Quantidade mínima</dt><dd>1</dd></div>
        <div><dt>Unidade fornecimento</dt><dd>Unidade</dd></div>
        <div><dt>Valor estimado (unitário)</dt><dd>Sigiloso</dd></div>
      </dl>
      ${situacao}
      <button type="button" data-test="botao-icone"><i class="fa-info-circle"></i></button>
      <button type="button" data-test="btn-expandir-proposta"><i class="fa-chevron-down"></i></button>
    </div>
    ${formulario}
  </div>`;
}

export function telaDaImitacao(itens: ItemDaImitacao[]): string {
  return `<header><span>Compras.gov.br (imitação)</span><span>3</span><span>mensagens</span></header>
  <main>
    <h1>Cadastrar proposta</h1>
    <section class="termo"><a>Termo de Aceitação.</a></section>
    <div class="itens">${itens.map(cartaoDaImitacao).join("\n")}</div>
    <nav><button aria-label="Página 1">1</button><button aria-label="Página 2">2</button></nav>
  </main>`;
}
