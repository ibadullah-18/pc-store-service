# KomputerServis

Kompüter satışı, təmiri, ehtiyat hissələri və aksesuarlar üçün veb layihə.

## Backend

.NET 10 SDK tələb olunur. Visual Studio-da KomputerServis.slnx faylını açın və KomputerServis.Api layihəsini başladın. Terminaldan işə salmaq üçün:

    dotnet run --project backend/KomputerServis.Api

Health check http://localhost:5092/health ünvanındadır. OpenAPI sənədi Development mühitində http://localhost:5092/openapi/v1.json ünvanındadır.

## Frontend

Node.js 24 və npm ilə yoxlanılır. Layihənin kökündən:

    cd frontend
    npm ci
    npm run dev

Frontend http://localhost:3000 ünvanındadır. Yoxlama üçün npm run lint və npm run build komandalarını işlədin.
