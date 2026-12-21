# Publicação somente de código

A Vercel usa `bun run build:code-only`: gera o cliente Prisma, compila a aplicação
e copia os recursos da distribuição standalone. O comando não executa o
diagnóstico fiscal da Amazon, o baseline ou as migrações Prisma, nem o bootstrap
do Kanban. Os comandos operacionais foram mantidos para execução separada.
A configuração de cron não foi alterada.

Antes de promover uma release com alteração de schema, planeje em separado o
backup, a execução revisada das migrações e a compatibilidade de rollback.
Não promova uma versão que exige migrações ainda pendentes. Use credenciais
e dados isolados para validar prévias e nunca reutilize credenciais produtivas.
