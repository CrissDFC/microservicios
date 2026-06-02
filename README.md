# POS Serverless Sales API

Proyecto educativo con backend serverless en AWS SAM y frontend POS en React/Vite.

## Prerrequisitos

- Java 21
- Maven 3.8+
- AWS SAM CLI 1.100+
- Node.js 20+
- Credenciales AWS configuradas para la cuenta y región de despliegue

## Backend

Compilar y probar:

```bash
mvn test
mvn clean package -DskipTests
```

Validar y construir SAM:

```bash
sam validate
sam build
```

Desplegar por primera vez:

```bash
sam deploy --guided
```

En despliegues posteriores, si existe `samconfig.toml`:

```bash
sam deploy
```

El stack publica el output `ApiBaseUrl`, que contiene la URL base de API Gateway. También se puede consultar con:

```bash
aws cloudformation describe-stacks \
  --stack-name <STACK_NAME> \
  --query "Stacks[0].Outputs[?OutputKey=='ApiBaseUrl'].OutputValue" \
  --output text
```

## Frontend

Instalar dependencias y ejecutar pruebas:

```bash
cd pos-frontend
npm install
npm test
```

Configurar la URL real de API Gateway antes de compilar:

```bash
export VITE_API_BASE_URL=<ApiBaseUrl>
npm run build
```

Servir el bundle de producción localmente:

```bash
npm run preview
```

Para desarrollo:

```bash
export VITE_API_BASE_URL=<ApiBaseUrl>
npm run dev
```

## Endpoints

- `POST /products`: registra productos.
- `GET /products/search?q=<term>`: busca productos por `productId` exacto o fragmento de nombre.
- `POST /sales`: registra una venta completa como un solo item de DynamoDB con `detail.items`.

## Funcionamiento

<img width="1451" height="761" alt="image" src="https://github.com/user-attachments/assets/ede68861-c5ce-42a0-b517-3a72d85de3fe" />

<img width="1469" height="759" alt="image" src="https://github.com/user-attachments/assets/77918e4d-068f-4c9b-9bf3-b834ccebdf51" />

<img width="1457" height="758" alt="image" src="https://github.com/user-attachments/assets/fd0a31a1-f210-468b-bf20-5c572f5450fa" />

<img width="1469" height="754" alt="image" src="https://github.com/user-attachments/assets/e26a95ab-ca8f-4bd0-ac30-b7d4c5397de2" />

<img width="1461" height="750" alt="image" src="https://github.com/user-attachments/assets/ef93f92f-507f-4377-8e2b-f9a1329411dd" />
