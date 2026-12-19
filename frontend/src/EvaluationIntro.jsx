import React from 'react';

export default function EvaluationIntro({ onNew, onHistory }) {
  return <div className="guide evaluation-intro">
    <section className="panel guide-section evaluation-purpose">
      <p className="eyebrow">PARA QUE SERVE?</p>
      <h2>Perceber as dificuldades a tempo é o primeiro passo para oferecer apoio.</h2>
      <p className="purpose-lead">O Aluno em Foco foi pensado para ajudar a equipe acadêmica a reconhecer perfis que merecem atenção e organizar ações de apoio antes que as dificuldades levem à desistência.</p>
      <p>A avaliação reúne dados do primeiro semestre e usa um modelo de classificação para identificar se o perfil se aproxima mais dos casos de evasão ou de conclusão presentes na base estudada. Esse resultado oferece um ponto de partida para priorizar o contato e conhecer a realidade de cada estudante.</p>
      <p>A proposta é antecipar a conversa: perceber dificuldades acadêmicas, financeiras ou de adaptação, entender o que está acontecendo e combinar formas de ajudar. É nesse contato que a equipe pode identificar as necessidades reais e planejar ações que favoreçam a permanência e a conclusão do curso.</p>
      <div className="purpose-benefits">
        <article><span aria-hidden="true">01</span><h3>Antecipar o contato</h3><p>Usar os sinais apresentados na avaliação para orientar a atenção da equipe e abrir uma conversa com o estudante.</p></article>
        <article><span aria-hidden="true">02</span><h3>Entender as dificuldades</h3><p>Ouvir o estudante e verificar quais obstáculos estão afetando sua trajetória, sem tirar conclusões apenas pela previsão.</p></article>
        <article><span aria-hidden="true">03</span><h3>Apoiar a conclusão</h3><p>Registrar o apoio combinado, marcar os próximos contatos e acompanhar as ações para ajudar o estudante a seguir no curso.</p></article>
      </div>
      <p className="purpose-closing">Cada avaliação pode ser o início de um acompanhamento mais próximo, com atenção às dificuldades e aos próximos passos de cada estudante.</p>
    </section>
    <section className="panel guide-section"><h2>Da avaliação ao acompanhamento</h2><div className="evaluation-options"><div><h3>Nova avaliação</h3><p>Preencha os indicadores do primeiro semestre para consultar a classificação e iniciar um registro. Use dados fictícios para conhecer o funcionamento do sistema.</p><button className="primary" onClick={onNew}>Iniciar nova avaliação</button></div><div><h3>Histórico e acompanhamento</h3><p>Consulte as avaliações registradas, retome os contatos e atualize as anotações. Assim, o apoio combinado fica organizado para a equipe.</p><button className="evaluation-secondary" onClick={onHistory}>Consultar histórico</button></div></div></section>
    <p className="purpose-note">Projeto de pesquisa e aprendizagem. A previsão é uma estimativa e precisa ser confirmada pela equipe; ela não identifica, sozinha, as causas de uma possível desistência. O modelo foi estudado em uma base portuguesa. O uso em instituições brasileiras exige mais testes e validação local.</p>
  </div>;
}