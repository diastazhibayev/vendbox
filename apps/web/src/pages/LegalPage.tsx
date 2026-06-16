import { useNavigate } from 'react-router-dom'

type Section = {
  id: string
  title: string
  content: React.ReactNode
}

const SECTIONS: Section[] = [
  {
    id: 'payment',
    title: 'Оплата банковской картой онлайн',
    content: (
      <>
        <p>
          Наш сайт подключён к интернет-эквайрингу, и вы можете оплатить товар банковской картой Visa
          или Mastercard. После выбора товара откроется защищённое окно с платёжной страницей
          процессингового центра <strong>TipTop Pay</strong>, где необходимо ввести данные вашей
          банковской карты. Для дополнительной аутентификации используется протокол 3-D Secure.
        </p>
        <p className="mt-3">
          Оплата принимается за товары (презервативы, интимные смазки и сопутствующие товары),
          реализуемые через вендинговые автоматы <strong>Hotel Vend Box</strong>, установленные
          в отелях Казахстана. Покупка совершается путём сканирования QR-кода на автомате и
          оплаты через мобильный браузер.
        </p>
        <p className="mt-3">
          На платёжной странице необходимо ввести: номер карты, имя владельца, срок действия и
          трёхзначный код безопасности (CVV2 для Visa или CVC2 для Mastercard). Все данные
          указаны на поверхности вашей карты.
        </p>

        <h3 className="font-semibold text-gray-700 mt-4 mb-1">Гарантии безопасности</h3>
        <p>
          Процессинговый центр TipTop Pay защищает и обрабатывает данные вашей карты по стандарту
          PCI DSS 3.0. Передача информации происходит с применением SSL-шифрования по закрытым
          банковским сетям. TipTop Pay не передаёт данные вашей карты нам или третьим лицам.
        </p>
        <p className="mt-3">
          По вопросам совершённого платежа обращайтесь в службу поддержки TipTop Pay:&nbsp;
          <a href="mailto:support-kz@tiptoppay.inc" className="text-blue-600 underline">
            support-kz@tiptoppay.inc
          </a>
        </p>
      </>
    ),
  },
  {
    id: 'delivery',
    title: 'Выдача товара',
    content: (
      <>
        <p>
          Товар выдаётся автоматически вендинговым автоматом в течение нескольких секунд после
          подтверждения оплаты. Покупателю необходимо самостоятельно извлечь товар из
          открывшейся ячейки автомата. Адресная доставка не предусмотрена.
        </p>
        <p className="mt-3">
          Если ячейка автомата не открылась в течение 60 секунд после оплаты — обратитесь на
          ресепшн отеля или напишите нам по адресу{' '}
          <a href="mailto:support@hotelvend.kz" className="text-blue-600 underline">
            support@hotelvend.kz
          </a>{' '}
          с указанием номера заказа. Средства будут возвращены в полном объёме.
        </p>
      </>
    ),
  },
  {
    id: 'refund',
    title: 'Возврат денежных средств',
    content: (
      <>
        <p>
          При проведении онлайн-оплаты посредством банковских карт возврат наличными не
          допускается. Возврат осуществляется исключительно на карту, с которой была совершена
          оплата.
        </p>
        <p className="mt-3">
          В связи с особенностями категории товаров (средства личной гигиены и интимные
          принадлежности), возврат физически полученного товара надлежащего качества не
          производится в соответствии с законодательством Республики Казахстан о защите прав
          потребителей.
        </p>

        <h3 className="font-semibold text-gray-700 mt-4 mb-2">Возврат средств производится в случаях:</h3>
        <ul className="list-disc list-inside space-y-1 text-gray-600">
          <li>Деньги списаны, но товар не был выдан автоматом (технический сбой)</li>
          <li>Произошло ошибочное двойное списание</li>
        </ul>

        <h3 className="font-semibold text-gray-700 mt-4 mb-2">Порядок возврата:</h3>
        <ol className="list-decimal list-inside space-y-1 text-gray-600">
          <li>
            Напишите на{' '}
            <a href="mailto:support@hotelvend.kz" className="text-blue-600 underline">
              support@hotelvend.kz
            </a>{' '}
            с темой "Возврат"
          </li>
          <li>Укажите номер заказа (отображается на экране после оплаты)</li>
          <li>При необходимости приложите копию документа, удостоверяющего личность</li>
        </ol>

        <p className="mt-3">
          Возврат производится на банковскую карту в течение <strong>10 рабочих дней</strong> с
          момента получения заявления.
        </p>

        <h3 className="font-semibold text-gray-700 mt-4 mb-2">Случаи отказа в совершении платежа:</h3>
        <ul className="list-disc list-inside space-y-1 text-gray-600">
          <li>Карта не предназначена для интернет-платежей</li>
          <li>Недостаточно средств на карте</li>
          <li>Данные карты введены неверно</li>
          <li>Истёк срок действия карты</li>
        </ul>
      </>
    ),
  },
  {
    id: 'privacy',
    title: 'Конфиденциальность',
    content: (
      <>
        <p>
          Предоставляемая вами персональная информация (имя, e-mail, данные банковской карты)
          является конфиденциальной и не подлежит разглашению. Данные банковской карты
          передаются только в зашифрованном виде и не сохраняются на наших серверах.
        </p>
        <p className="mt-3">
          Мы используем персональные данные исключительно для обеспечения работы сервиса и
          обработки платежей. Мы не передаём персональные данные третьим лицам, за исключением
          случаев, предписанных действующим законодательством Республики Казахстан.
        </p>
        <p className="mt-3">
          Сайт может содержать ссылки на сторонние сервисы. Мы не несём ответственности за
          политику конфиденциальности таких ресурсов.
        </p>
        <p className="mt-3">
          По вопросам конфиденциальности обращайтесь:{' '}
          <a href="mailto:support@hotelvend.kz" className="text-blue-600 underline">
            support@hotelvend.kz
          </a>
        </p>
      </>
    ),
  },
  {
    id: 'legal-entity',
    title: 'Юридическое лицо',
    content: (
      <p className="text-gray-400 italic">
        ИП СУЛТАНБЕРДИЕВ, БИН 910511302143, Адрес:  Целиноградский район, Талапкер, УЛИЦА 11, дом 34. kvitlich@gmail.com
      </p>
    ),
  },
]

export default function LegalPage() {
  const navigate = useNavigate()

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white border-b border-gray-200 px-4 py-3 flex items-center gap-3 sticky top-0 z-10">
        <button onClick={() => navigate(-1)} className="text-blue-600 text-lg">←</button>
        <h1 className="font-bold text-gray-800">Правовая информация</h1>
      </div>

      <div className="max-w-2xl mx-auto p-4 space-y-6">
        {SECTIONS.map((section) => (
          <div key={section.id} className="bg-white rounded-xl shadow-sm p-5">
            <h2 className="font-bold text-gray-800 text-base mb-3 pb-2 border-b border-gray-100">
              {section.title}
            </h2>
            <div className="text-sm text-gray-600 leading-relaxed">
              {section.content}
            </div>
          </div>
        ))}
      </div>

      <div className="h-8" />
    </div>
  )
}
