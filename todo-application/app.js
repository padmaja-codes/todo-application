const express = require('express')
const path = require('path')
const {open} = require('sqlite')
const sqlite3 = require('sqlite3')
const {format, isValid, parse} = require('date-fns')

const app = express()
app.use(express.json())

const dbPath = path.join(__dirname, 'todoApplication.db')
let db = null

const initializeDbAndServer = async () => {
  try {
    db = await open({
      filename: dbPath,
      driver: sqlite3.Database,
    })
    app.listen(3000, () => {
      console.log('Server Running at http://localhost:3000/')
    })
  } catch (e) {
    console.log(`DB Error: ${e.message}`)
    process.exit(1)
  }
}

initializeDbAndServer()

const VALID_PRIORITIES = ['HIGH', 'MEDIUM', 'LOW']
const VALID_STATUS = ['TO DO', 'IN PROGRESS', 'DONE']
const VALID_CATEGORY = ['WORK', 'HOME', 'LEARNING']

const formattedDate = datestr => {
  const parsed = parse(datestr, 'yyyy-M-d', new Date())
  if (!isValid(parsed)) return null
  return format(parsed, 'yyyy-MM-dd')
}

const validateTodoInput = (req, res, next) => {
  const {priority, status, category, dueDate, due_date} = {
    ...req.query,
    ...req.body,
  }

  if (priority !== undefined && !VALID_PRIORITIES.includes(priority)) {
    return res.status(400).send('Invalid Todo Priority')
  }
  if (status !== undefined && !VALID_STATUS.includes(status)) {
    return res.status(400).send('Invalid Todo Status')
  }
  if (category !== undefined && !VALID_CATEGORY.includes(category)) {
    return res.status(400).send('Invalid Todo Category')
  }

  let dateInput = dueDate || due_date
  if (dateInput !== undefined) {
    const normalized = formattedDate(dateInput)
    if (normalized === null) {
      return res.status(400).send('Invalid Due Date')
    }
    req.normalizedDueDate = normalized
  }

  next()
}

app.get('/todos/', validateTodoInput, async (req, res) => {
  const {search_q = '', priority, status, category} = req.query

  const filters = []
  if (search_q) {
    filters.push(`todo LIKE '%${search_q}%'`)
  }
  if (status) {
    filters.push(`status = '${status}'`)
  }
  if (priority) {
    filters.push(`priority = '${priority}'`)
  }
  if (category) {
    filters.push(`category = '${category}'`)
  }

  const whereClause = filters.length > 0 ? `WHERE ${filters.join(' AND ')}` : ''
  const query = `
    SELECT id, todo, priority, status, category, due_date AS dueDate
    FROM todo ${whereClause};`
  const todos = await db.all(query)
  res.send(todos)
})

app.get('/todos/:todoId/', async (req, res) => {
  const {todoId} = req.params
  const query = `
    SELECT id, todo, priority, status, category, due_date AS dueDate
    FROM todo WHERE id = ${todoId};`
  const todo = await db.get(query)
  res.send(todo)
})

app.get('/agenda/', validateTodoInput, async (req, res) => {
  const {date} = req.query
  const formatted = formattedDate(date)
  if (formatted === null) {
    return res.status(400).send('Invalid Due Date')
  }
  const query = `
    SELECT id, todo, priority, status, category, due_date AS dueDate
    FROM todo WHERE due_date = '${formatted}';`
  const todos = await db.all(query)
  res.send(todos)
})

app.post('/todos/', validateTodoInput, async (req, res) => {
  const {id, todo, priority, status, category} = req.body
  const dueDate = req.normalizedDueDate

  const query = `
    INSERT INTO todo (id, todo, priority, status, category, due_date)
    VALUES (${id}, '${todo}', '${priority}', '${status}', '${category}', '${dueDate}');`
  await db.run(query)
  res.send('Todo Successfully Added')
})

app.put('/todos/:todoId/', validateTodoInput, async (req, res) => {
  const {todoId} = req.params
  const {todo, priority, status, category} = req.body
  const dueDate = req.normalizedDueDate

  let updateColumn = ''
  if (status !== undefined) {
    updateColumn = 'Status Updated'
    await db.run(`UPDATE todo SET status = '${status}' WHERE id = ${todoId};`)
  } else if (priority !== undefined) {
    updateColumn = 'Priority Updated'
    await db.run(
      `UPDATE todo SET priority = '${priority}' WHERE id = ${todoId};`,
    )
  } else if (category !== undefined) {
    updateColumn = 'Category Updated'
    await db.run(
      `UPDATE todo SET category = '${category}' WHERE id = ${todoId};`,
    )
  } else if (dueDate !== undefined) {
    updateColumn = 'Due Date Updated'
    await db.run(
      `UPDATE todo SET due_date = '${dueDate}' WHERE id = ${todoId};`,
    )
  } else if (todo !== undefined) {
    updateColumn = 'Todo Updated'
    await db.run(`UPDATE todo SET todo = '${todo}' WHERE id = ${todoId};`)
  }

  res.send(updateColumn)
})

app.delete('/todos/:todoId/', async (req, res) => {
  const {todoId} = req.params
  const query = `DELETE FROM todo WHERE id = ${todoId};`
  await db.run(query)
  res.send('Todo Deleted')
})

module.exports = app
