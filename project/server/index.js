import express from 'express'
import apiRoutes from './routes/api.js'

const app = express()

app.use(express.json())
app.use('/api', apiRoutes)

app.listen(3001, '127.0.0.1', () => {
  console.log('Mock API listening at http://127.0.0.1:3001')
})
