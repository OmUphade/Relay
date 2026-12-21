import { MongoClient } from 'mongodb'

export async function connect(
  uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/relay',
) {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 })
  try {
    await client.connect()
    const items = client.db().collection('equipment')
    await items.createIndex({ tag: 1 }, { unique: true })
    return { items, close: () => client.close() }
  } catch (error) {
    await client.close()
    throw error
  }
}
