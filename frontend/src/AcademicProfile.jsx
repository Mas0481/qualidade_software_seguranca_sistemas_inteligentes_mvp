import React from 'react';
import profile from './assets/academic-profile.json';

function Info({ label, value }) {
  return <div><dt>{label}</dt><dd>{value || 'Não informado'}</dd></div>;
}
export default function AcademicProfile() {
  return <div className="guide academic-profile">

    <section className="panel guide-section"><h2>Dados do aluno</h2><dl className="academic-details"><Info label="Aluno" value={profile.student.name}/><Info label="Matrícula" value={profile.student.registration}/><Info label="Projeto" value="Aluno em Foco"/><Info label="Atuação no projeto" value="Desenvolvimento e apresentação do MVP"/></dl></section>
    <section className="panel guide-section"><h2>Dados da instituição</h2><dl className="academic-details"><Info label="Instituição" value={profile.institution.name}/><Info label="Nome completo" value={profile.institution.fullName}/></dl></section>
    <section className="panel guide-section"><h2>Dados do curso</h2><dl className="academic-details"><Info label="Curso" value={profile.course.name}/><Info label="Nível" value={profile.course.level}/><Info label="Sprint" value={profile.course.sprint}/><Info label="Trabalho" value="Mínimo Produto Viável (MVP)"/></dl><a href={profile.course.url} target="_blank" rel="noopener noreferrer">Acessar a sprint na plataforma da instituição ↗</a></section>
    <section className="panel guide-section"><h2>Finalidade do trabalho</h2><p>O Aluno em Foco foi desenvolvido para estudar a classificação de perfis de estudantes em duas classes: evasão e conclusão. O treinamento usa Python e Scikit-Learn. Na aplicação, feita com React e FastAPI, é possível preencher os dados, consultar a previsão e registrar o acompanhamento.</p><p>Este trabalho faz parte do curso informado acima. Os dados usados no modelo são portugueses. Para aplicar o sistema em uma instituição brasileira, ainda será preciso testar o modelo com dados e critérios locais.</p></section>
  </div>;
}