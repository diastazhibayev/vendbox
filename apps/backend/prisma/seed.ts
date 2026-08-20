import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  console.log('Seeding database...')

  // Hotel
  const hotel = await prisma.hotel.upsert({
    where: { id: 'seed-hotel-1' },
    update: { name: 'Казахстан Отель', address: 'ул. Абая 1, Алматы' },
    create: {
      id: 'seed-hotel-1',
      name: 'Казахстан Отель',
      address: 'ул. Абая 1, Алматы',
    },
  })
  console.log(`Hotel: ${hotel.name}`)

  // Staff
  const ownerHash = await bcrypt.hash('admin123', 10)
  const managerHash = await bcrypt.hash('manager123', 10)
  const workerHash = await bcrypt.hash('worker123', 10)

  const owner = await prisma.staff.upsert({
    where: { email: 'admin@hotel.kz' },
    update: {},
    create: {
      email: 'admin@hotel.kz',
      passwordHash: ownerHash,
      role: 'owner',
      name: 'Admin Owner',
      hotelId: null,
    },
  })

  const manager = await prisma.staff.upsert({
    where: { email: 'manager@hotel.kz' },
    update: {},
    create: {
      email: 'manager@hotel.kz',
      passwordHash: managerHash,
      role: 'manager',
      name: 'Hotel Manager',
      hotelId: hotel.id,
    },
  })

  const worker = await prisma.staff.upsert({
    where: { email: 'worker@hotel.kz' },
    update: {},
    create: {
      email: 'worker@hotel.kz',
      passwordHash: workerHash,
      role: 'worker',
      name: 'Hotel Worker',
      hotelId: hotel.id,
    },
  })
  console.log(`Staff created: ${owner.email}, ${manager.email}, ${worker.email}`)

  // Products
  const productData = [
    { id: 'seed-product-1', name: 'Вода 0.5л', price: 500 },
    { id: 'seed-product-2', name: 'Сок Апельсин', price: 600 },
    { id: 'seed-product-3', name: 'Шоколад', price: 450 },
    { id: 'seed-product-4', name: 'Чипсы', price: 700 },
    { id: 'seed-product-5', name: 'Кофе 3в1', price: 300 },
    { id: 'seed-product-6', name: 'Жвачка', price: 200 },
    { id: 'seed-product-7', name: 'Батончик', price: 400 },
  ]

  const products = []
  for (const p of productData) {
    const product = await prisma.product.upsert({
      where: { id: p.id },
      update: { name: p.name, price: p.price },
      create: {
        id: p.id,
        name: p.name,
        price: p.price,
        currency: 'KZT',
      },
    })
    products.push(product)
  }
  console.log(`Products created: ${products.length}`)

  // Box
  const box = await prisma.box.upsert({
    where: { id: 'AABBCCDDEEFF' },
    update: {},
    create: {
      id: 'AABBCCDDEEFF',
      hotelId: hotel.id,
      location: 'Лобби, 1 этаж',
      status: 'offline',
    },
  })
  console.log(`Box: ${box.id} at ${box.location}`)

  // Slots 1-6. L7 is reserved for charger control.
  for (let i = 0; i < 6; i++) {
    const slotNumber = i + 1
    await prisma.slot.upsert({
      where: {
        boxId_slotNumber: { boxId: box.id, slotNumber },
      },
      update: { productId: products[i].id, status: 'available' },
      create: {
        boxId: box.id,
        slotNumber,
        productId: products[i].id,
        status: 'available',
      },
    })
  }
  console.log('Slots 1-6 created')

  console.log('\n--- Login Credentials ---')
  console.log('Owner:   admin@hotel.kz   / admin123')
  console.log('Manager: manager@hotel.kz / manager123')
  console.log('Worker:  worker@hotel.kz  / worker123')
  console.log('-------------------------')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
